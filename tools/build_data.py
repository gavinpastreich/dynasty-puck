#!/usr/bin/env python3
"""Dynasty Puck HQ data pipeline.

raw/2026-27/*  +  NHL public APIs (cached in tools/cache/)  +  tools/research/*.json
    ->  data/league.js, data/prospects.js, data/research.js   (window.DP = {...})
    ->  tools/build_report.txt                                (sanity checks)

Run:  python tools/build_data.py            (uses cache, fetches what's missing)
      python tools/build_data.py --refresh  (re-fetch landing pages + schedules)
      DP_OFFLINE=1 python tools/build_data.py   (never touch the network)
      python tools/build_data.py --no-fantrax   (everything but Fantrax: the last good snapshot stays)
"""
import csv
import datetime as dt
import functools
import hashlib
import json
import math
import os
import re
import sys
import unicodedata
from collections import Counter, defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Commissioner settings (config/league.json, editable on GitHub). Everything league-specific lives there. Read before the other
# parts of the build, which read it too: a slip of the pencil is said in words, not as a programmer's error
with open(os.path.join(ROOT, "config", "league.json"), encoding="utf-8") as _f:
    try:
        CFG = json.load(_f)
    except ValueError as _e:
        raise SystemExit("config/league.json can't be read, so the site stays as it was: a comma, a quote mark or a bracket is missing or one too many"
                         + (f", at line {_e.lineno} or just above it" if getattr(_e, "lineno", 0) else "") + " (the file's History on GitHub has the last good one)")

import draft_file  # noqa: E402
import fantrax_api as FX  # noqa: E402
import league_notes  # noqa: E402
import nhl_api as API  # noqa: E402
import scoreboard as SB  # noqa: E402
from scoreboard import skater_rows, goalie_rows  # noqa: E402 (shared with the live scoreboard job)
from team_names import earlier, league_files, new_names, old_names  # noqa: E402

RAW_NAME = CFG.get("rawFolder", "raw/2026-27")
RAW = os.path.join(ROOT, *RAW_NAME.split("/"))
SHEET_NAME = CFG.get("contractSheet", "Contract Sheet 2026-27.xlsx")
OUT = os.path.join(ROOT, "data")
RESEARCH = os.path.join(ROOT, "tools", "research")
REPORT = []

SEASON_LABEL = CFG.get("season", "2026-27")
_y0 = int(SEASON_LABEL[:4])
SEASON_FROM = f"{_y0}-07-01"  # league year: cap space traded from here on counts against this season's cap
SEASON_ID = _y0 * 10000 + _y0 + 1
# the commissioner's notice, the rule changes and the league's dates: whatever is wrong in them is left out and said, never a stopped build
LEAGUE_NOTES = league_notes.read(CFG, _y0)


def sy(k):
    """The label of the season k years from this one: sy(0) = "2026-27", sy(-1) = "2025-26" (`season` in config/league.json)."""
    return f"{_y0 + k}-{str(_y0 + k + 1)[2:]}"


def sid(k):
    """The same season as the NHL's id: sid(0) = 20262027, sid(-1) = 20252026."""
    return (_y0 + k) * 10000 + _y0 + k + 1


YEARS = [sy(i) for i in range(7)]
# League cap follows the NHL cap (see config capNote for sources); missing later seasons repeat the last known value
_caps = CFG.get("capByYear", {})
CAP_BY_YEAR = []
for _yr in YEARS:
    CAP_BY_YEAR.append(float(_caps.get(_yr, CAP_BY_YEAR[-1] if CAP_BY_YEAR else 104.0)))
CAP = int(round(CAP_BY_YEAR[0] * 1e6))
# Auction: the winning bid sets the contract length. Each band set applies from its offseason until a newer one.
BAND_SETS = {int(k): v for k, v in CFG.get("auctionBands", {}).items() if k.isdigit()}
BANDS_2026 = BAND_SETS.get(2026, {}).get("bands") or [[1.0, 2.9, 1], [3.0, 4.4, 2], [4.5, 7.4, 3], [7.5, 9.9, 4], [10.0, 13.9, 5], [14.0, None, 6]]


def bands_for(offseason_year):
    ks = [k for k in sorted(BAND_SETS) if k <= offseason_year]
    return BAND_SETS[ks[-1]]["bands"] if ks else BANDS_2026


def band_term(price, bands=None):
    term = 1
    for lo, hi, yrs in bands or bands_for(_y0):
        if price >= lo - 1e-9:
            term = yrs
    return term


HIST_SEASONS = [SEASON_ID - 40004, SEASON_ID - 30003, SEASON_ID - 20002, SEASON_ID - 10001]
NHL_GAMES = CFG.get("nhlGames", 84)  # 2026-27 is the first 84-game NHL season (verified from the club schedules)

# GM code -> Fantrax team name (mapping confirmed by the commissioner)
GMS = [(t["code"], t["name"]) for t in CFG["teams"]]
SCHED_NAME_TO_GM = {name: code for code, name in GMS}
# Earlier team names (trade history, a schedule from before a team was renamed) -> current GM
OLD_TEAM_NAMES = old_names(CFG, RAW)
PICK_YEARS = CFG.get("leagueDraft", {}).get("pickYears", [2026, 2027, 2028, 2029])
PICK_ROUNDS = CFG.get("leagueDraft", {}).get("rounds", 3)


def team_code(name):
    name = (name or "").strip()
    if name in SCHED_NAME_TO_GM:
        return SCHED_NAME_TO_GM[name]
    if name in OLD_TEAM_NAMES:
        return OLD_TEAM_NAMES[name]
    for code, _ in GMS:
        if code.lower() == name.lower():
            return code
    return None

SK_CATS = ["GP", "Pt-D", "G", "A", "PIM", "SOG", "STP", "Hit", "Blk", "Tk", "Cor"]
G_CATS = ["GP", "W", "GAA", "SV%", "SHO"]


def log(msg):
    print(msg)
    REPORT.append(msg)


# ----------------------------------------------------------------------------- helpers
_TODAY = []


def league_today():
    """The first day whose NHL games are not all in: the build's evidence runs through the day before (DP_TODAY wins).
    Not the UTC date: from 7 PM Eastern the UTC date is already tomorrow while tonight's games are still on, and a
    build then counted tonight's games as games every player had missed (2026-12-13, 01:58 UTC: 61 healthy regulars
    under 80% availability). Tonight is the NHL game day (Eastern, rolling over at 4 AM, as the live job and the game
    logs count it); it counts as played once every game that night is final, e.g. the refresh the live job starts
    when the night's last game ends. If the NHL's scores can't be read, tonight doesn't count."""
    if _TODAY:
        return _TODAY[0]
    env = os.environ.get("DP_TODAY")
    if env:
        day = dt.date.fromisoformat(env)
    else:
        gd = SB.game_day(SB.now_utc())
        day = gd
        try:
            d = API.get(f"{API.WEB}/score/{gd}", f"build_score_{gd}", max_age_days=0.005) or {}
            games = [g for g in d.get("games", []) if g.get("gameType") in (2, 3) and g.get("gameScheduleState") in (None, "OK")]
            if games and all(g.get("gameState") in SB.DONE for g in games):
                day = gd + dt.timedelta(days=1)
            log(f"Build day: {day} (NHL game day {gd}: {sum(g.get('gameState') in SB.DONE for g in games)}/{len(games)} games final)")
        except Exception as e:
            log(f"  ! NHL scores for {gd} not read ({e}): evidence through {gd - dt.timedelta(days=1)}")
    _TODAY.append(day)
    return day


@functools.lru_cache(maxsize=4)
def wjc_window(path=None):
    """The World Juniors from tools/research/wjc.json: {from, to, born} (the day before it starts to three days after it
    ends, and the earliest birth date that can play), or None when the file can't be read."""
    try:
        with open(path or os.path.join(RESEARCH, "wjc.json"), encoding="utf-8") as f:
            W = json.load(f)
        start, end = dt.date.fromisoformat(W["start"]), dt.date.fromisoformat(W["end"])
        return {"from": start - dt.timedelta(days=1), "to": end + dt.timedelta(days=3), "born": f"{int(W.get('born', 2007))}-01-01"}
    except (OSError, ValueError, KeyError, TypeError):
        return None


def landing_age(pid, days, today=None, window=None):
    """How many days a cached NHL player page may be: `days`, or less than one for a player young enough for the World
    Juniors while it's on, so the tournament lines in his page (seasonTotals "WJC-20", World Juniors page) are a
    night old at most. His birth date comes from the copy on file; a player with no copy is fetched anyway."""
    W = window if window is not None else wjc_window()
    if not W or not (W["from"] <= (today or league_today()) <= W["to"]):
        return days
    try:
        with open(API._path(f"landing_{pid}"), encoding="utf-8") as f:
            dob = json.load(f).get("birthDate") or ""
    except (OSError, ValueError):
        return days
    return 0.9 if dob >= W["born"] else days


def career_games(landing, season=SEASON_ID):
    """(NHL games before this season, NHL games this season) from the season lines of a player's NHL page. The page also has
    a career total, but the NHL updates it hours after the season lines (2026-12-20: a game behind for 37 players, so a
    player could graduate a night late)."""
    n = [0, 0]
    for s in landing.get("seasonTotals") or []:
        if s.get("gameTypeId") == 2 and s.get("leagueAbbrev") == "NHL":
            n[s.get("season") == season] += s.get("gamesPlayed") or 0
    return n[0], n[1]


NICK = {
    "matt": "matthew", "mitch": "mitchell", "alex": "alexander", "zach": "zachary", "nick": "nicholas",
    "mike": "michael", "jake": "jacob", "josh": "joshua", "max": "maxim", "sam": "samuel", "tom": "thomas",
    "tim": "timothy", "will": "william", "cam": "cameron", "dan": "daniel", "danny": "daniel",
    "chris": "christopher", "jon": "jonathan", "joe": "joseph", "tony": "anthony", "andy": "andrew",
    "vince": "vincent", "nate": "nathan", "ben": "benjamin", "fred": "frederick", "pat": "patrick",
    "rob": "robert", "bob": "robert", "steve": "steven", "jt": "jt", "tj": "tj", "cj": "cj", "pj": "pj",
    "jj": "jj", "aj": "aj", "gabe": "gabriel", "zac": "zachary", "freddy": "frederick", "ollie": "oliver",
    "johnny": "john", "jonny": "john", "matty": "matthew", "maxime": "maxim", "evgenii": "evgeny",
    "evgeni": "evgeny", "yegor": "egor", "ilia": "ilya", "iliya": "ilya", "artem": "artyom",
    "alexandre": "alexander", "aleksandr": "alexander", "aleksander": "alexander", "alexei": "alexey",
    "aleksei": "alexey", "dmitri": "dmitry", "dmitrii": "dmitry", "nikolai": "nikolay", "vasili": "vasily",
    "vasily": "vasily", "vasiliy": "vasily", "andrei": "andrey", "sergei": "sergey", "arseni": "arseny",
    "arseniy": "arseny", "yaroslav": "yaroslav", "danil": "daniil", "mikhail": "mikhail", "pyotr": "petr",
    "pytor": "petr", "mathew": "matthew", "tommy": "thomas", "mikey": "michael", "jeff": "jeffrey",
    "timmy": "timothy", "charlie": "charles", "billy": "william", "bill": "william", "teddy": "theodore", "zachery": "zachary", "joshua": "joshua", "jacob": "jacob",
}


def read_published(name, keys):
    """{key: value} of the "DP.<key>=<JSON>;" lines in a published data file (data/<name>.js), {} when it can't be read."""
    out = {}
    try:
        with open(os.path.join(OUT, name + ".js"), encoding="utf-8") as f:
            for line in f:
                m = re.match(r"(?:window\.DP=window\.DP\|\|\{\};)?DP\.(\w+)=(.*);$", line.rstrip("\n"))
                if m and m.group(1) in keys:
                    out[m.group(1)] = json.loads(m.group(2))
    except (OSError, ValueError) as e:
        print(f"  ! data/{name}.js from the last build not read: {e}")
        return {}
    return out


@functools.lru_cache(maxsize=1)
def last_build():
    """What the last build published, before this one writes over it: {"players": {app id: player}, "car": {app id: older
    career lines}, "nhl": the NHL part (this season's only), "picks": {overall pick: this summer's draftee}}. One player page or
    one team's schedule that doesn't come (a time-out, "too many requests") would otherwise be published as a player with 0
    career games or a team without games, and nothing else notices: the data gate only sees big drops."""
    L = read_published("league", ("meta", "nhl", "players"))
    same = (L.get("meta") or {}).get("seasonId") == SEASON_ID
    P = read_published("prospects", ("prospects",)).get("prospects") or {}
    return {"players": {p["id"]: p for p in L.get("players") or []}, "car": read_published("career", ("careerOld",)).get("careerOld") or {},
            "nhl": (L.get("nhl") or {}) if same else {}, "same": same, "picks": {r["ov"]: r for r in P.get(f"draft{_y0}") or []}}


def page_from_last(p, last):
    """The fields of a player's NHL page as the last build had them (tonight's didn't come). His career games before
    this season (`cgp_pre`) are the last build's too, so main() adds the ones he has played by tonight. False when the last
    build had no page either."""
    o = last["players"].get(p["id"])
    if not o or o.get("cgps") or not o.get("dob") or o.get("nhl") != p.get("nhl"):
        return False
    for k in ("cgp", "dob", "sh", "ht", "wt", "nat", "nt", "slug"):
        p[k] = o.get(k)
    p["hs"] = o.get("hs") or 0
    if o.get("dr"):
        p["dr"] = o["dr"]
    p["car"] = (last["car"].get(p["id"]) or []) + (o.get("car") or [])
    p["cgp_pre"] = int(p["cgp"] - (o.get("ytd") or [0])[0]) if last["same"] else int(p["cgp"])
    return True


def fix_text(s):
    """Repair text the NHL API serves double-encoded (UTF-8 bytes read as CP1252): 'BÃ\xadlÃ\xad TygÅ\u2122i' -> 'Bílí Tygři'."""
    if not s or not re.search("[\u00c3\u00c5\u00c4\u00c2]", s):
        return s
    for enc in ("cp1252", "latin-1"):
        try:
            return s.encode(enc).decode("utf-8")
        except (UnicodeEncodeError, UnicodeDecodeError):
            continue
    return s


# letters NFKD doesn't split into a plain letter and a mark: dropped before, so "Mølgaard" was "mlgaard" and missed
# "Molgaard" (fifth data audit, 2026-12-18)
FOLD = str.maketrans({"ø": "o", "Ø": "O", "æ": "ae", "Æ": "AE", "ł": "l", "Ł": "L", "đ": "d", "Đ": "D", "ð": "d", "þ": "th",
                      "ß": "ss", "œ": "oe", "Œ": "OE"})


def strip_accents(s):
    return unicodedata.normalize("NFKD", str(s).translate(FOLD)).encode("ascii", "ignore").decode()


# one player, two names in the sources (normalised): the NHL's or Daily Faceoff's -> the site's (Fantrax export). Daily
# Faceoff's "Elias Nils Pettersson" is Vancouver's defenseman; the build tells him from the forward by position.
# (Fifth data audit, 2026-12-18: these had no NHL stats or no lineup / injury data.)
NAME_ALIAS = {
    "jack st ivany": "john st ivany", "bo groulx": "benoit olivier groulx", "atley calvert": "atlee calvert",
    "bokondji imama": "boko imama", "nico daws": "nicolas daws", "elias nils pettersson": "elias pettersson",
}


def name_keys(s):
    """All normalised keys for a name, e.g. 'Jeffrey (JP) Hurlbert' -> ['jeffrey hurlbert', 'jp hurlbert']."""
    keys = [norm_name(s)]
    m = re.match(r"\s*(\S+)\s*\((.+?)\)\s*(.+)", str(s))
    if m:
        keys.append(norm_name(m.group(2) + " " + m.group(3)))
    return keys


def norm_name(s):
    s = strip_accents(s).lower()
    s = re.sub(r"\(.*?\)", " ", s)
    s = s.replace(".", "").replace("'", "").replace("-", " ")
    parts = [p for p in re.split(r"[^a-z]+", s) if p and p not in ("jr", "sr", "ii", "iii")]
    if not parts:
        return ""
    parts[0] = NICK.get(parts[0], parts[0])
    s = " ".join(parts)
    return NAME_ALIAS.get(s, s)


def last_key(s):
    n = norm_name(s).split()
    return (n[-1] if n else "", n[0][:1] if n else "")


def first_ok(a, b):
    """True when two names plausibly share a first name (after nickname canonicalisation)."""
    fa, fb = norm_name(a).split()[:1], norm_name(b).split()[:1]
    if not fa or not fb:
        return False
    fa, fb = fa[0], fb[0]
    return fa == fb or (len(fa) >= 3 and len(fb) >= 3 and (fa.startswith(fb[:3]) and fb.startswith(fa[:3])))


def num(x, default=0.0):
    if x is None:
        return default
    if isinstance(x, (int, float)):
        return float(x) if not (isinstance(x, float) and math.isnan(x)) else default
    s = str(x).strip().replace(",", "").replace("%", "").replace("$", "")
    if s in ("", "-", "--", "nan"):
        return default
    try:
        return float(s)
    except ValueError:
        return default


def age_on(dob, on=f"{_y0}-09-16"):
    if not dob:
        return None
    b = dt.date.fromisoformat(dob)
    d = dt.date.fromisoformat(on)
    return round((d - b).days / 365.2425, 2)


def years_old(dob, on):
    """Whole years old on a date, by the calendar. age_on() rounds to 2 decimals, so int(age_on()) made a Jan 1 birthday
    a year older (24.997 -> 25.00 -> 25): the aging curves and the comps group by this instead."""
    b = dt.date.fromisoformat(dob)
    d = dt.date.fromisoformat(on)
    return d.year - b.year - ((d.month, d.day) < (b.month, b.day))


def pos_group(code):
    code = (code or "").upper()
    if code in ("G",):
        return "G"
    if code in ("D", "LD", "RD"):
        return "D"
    return "F"


# ----------------------------------------------------------------------------- the season's set-up
CHECKLIST = '(docs/COMMISSIONER.md, "New season checklist")'


def check_setup():
    """A new season's settings and files go in by hand, on GitHub (docs/COMMISSIONER.md "New season checklist"). Half done, or with
    last season's file under a new name, the build would stop with a programmer's error, or worse: show last season's numbers
    as this season's. It stops here instead, with everything that is missing in one line, and the site stays as it was."""
    bad = []
    if SEASON_LABEL != sy(0):
        bad.append(f'"season" is written like "{sy(0)}", not "{SEASON_LABEL}"')
    if sy(0) not in _caps:
        bad.append(f'"capByYear" has no {sy(0)}')
    dl = str((CFG.get("hometownDiscount") or {}).get("tradeDeadline") or "")[:10]
    if dl and not f"{_y0}-09" < dl < f"{_y0 + 1}-07":
        bad.append(f'"tradeDeadline" is {dl}, not a day in {sy(0)}')
    if not os.path.isdir(RAW):
        bad.append(f'there is no folder {RAW_NAME} ("rawFolder"), with the contract sheet, Fantrax\'s exports and the schedule in it')
    else:
        bad += check_files()
    if bad:
        raise SystemExit(f"Not everything for {sy(0)} is there yet, so the site stays as it was. Missing or wrong: {'; '.join(bad)} {CHECKLIST}")


def check_files():
    bad, gone, same = [], [], []

    def last_seasons(name):
        """Is it a copy of a file of the season before? (By content, whatever it is called.)"""
        with open(os.path.join(RAW, name), "rb") as f:
            mine = f.read()
        for folder in earlier(RAW)[:1]:
            for fn in os.listdir(folder):
                path = os.path.join(folder, fn)
                if os.path.isfile(path) and os.path.getsize(path) == len(mine) and open(path, "rb").read() == mine:
                    same.append(f"{name} is last season's file ({os.path.basename(folder)}/{fn})")
                    return True
        return False
    names = sorted(os.listdir(RAW))
    if SHEET_NAME not in names:
        other = [n for n in names if n.lower().endswith((".xlsx", ".xls")) and not n.startswith("~")]
        gone.append(f'"{SHEET_NAME}" ("contractSheet"' + (f"; {', '.join(other)} is there" if other else "") + ")")
    elif not last_seasons(SHEET_NAME):
        import openpyxl
        import warnings
        warnings.filterwarnings("ignore")
        try:
            wb = openpyxl.load_workbook(os.path.join(RAW, SHEET_NAME), data_only=True)
            head = [str(c) for c in next(wb["Contract Sheet"].iter_rows(max_row=1, values_only=True), ())] if "Contract Sheet" in wb.sheetnames else None
        except Exception as e:   # (a page saved as .xlsx, half an upload)
            bad.append(f'"{SHEET_NAME}" can\'t be opened as an Excel file ({type(e).__name__})')
        else:
            if head is None:
                bad.append(f'"{SHEET_NAME}" has no tab called "Contract Sheet"')
            elif sy(0) not in head:
                bad.append(f'"{SHEET_NAME}" has no {sy(0)} column')
            elif not FX.LEAGUE_SERVER:
                bad += check_auction(sheet_rows(wb)[0])
    for what, k in (("Skaters_Official", -1), ("Skaters_Projected", 0), ("Goalies_Official", -1), ("Goalies_Projected", 0)):
        n = fx_name(what, k)
        if n not in names:
            gone.append(f'"{n}"')
        else:
            last_seasons(n)
    if "h2h_schedule_fantrax.txt" not in names:
        gone.append('"h2h_schedule_fantrax.txt"')
    else:
        bad += check_schedule()
    # the whole folder of last season copied: its nightly logs would count as this season's
    logs = sorted(os.listdir(GL_DIR))[:1] if os.path.isdir(GL_DIR) else []
    first = min((e.get("d") or "9" for e in FX._load(FX.MOVES, [])), default="9")
    if (logs and logs[0] < f"{_y0}-07") or first < f"{_y0}-07":
        bad.append(f"{RAW_NAME} has last season's nightly files in it: of last season's folders only league/ may be copied")
    return ([f"not in {RAW_NAME}: " + ", ".join(gone)] if gone else []) + bad + same


def auction_deals(sheet):
    """The contract sheet's rows won at the auction this season started with, counted the way the price model counts them
    (engine.js calibrateAuction): a BID deal of a team, signed that summer."""
    return [r for r in sheet if r["gm"] and r["ct"] == "BID" and r["signed"] == _y0]


# fewer than two a team: under half of the only normal summer on file (2026: 62 to 64 sales), and too few to fit the price of a
# win to (docs/BUILD_NOTES.md "The change to a new season"). The price model stops at the same number (E.minSales)
MIN_SALES = 2 * len(GMS)


def check_auction(sheet):
    """No sale of this summer's auction on the contract sheet: last season's sheet under a new name (saved again, so its bytes
    differ), or the results were never pasted in. Every deal's length and the price model would be wrong."""
    if auction_deals(sheet):
        return []
    import openpyxl

    def same(folder, fn):   # the same contracts, row by row, whatever else about the file is different
        try:
            wb = openpyxl.load_workbook(os.path.join(folder, fn), data_only=True)
            old = sheet_rows(wb)[0] if "Contract Sheet" in wb.sheetnames else []
        except Exception:   # (another table, or not one at all)
            return False
        key = lambda r: (norm_name(r["name"]), r["gm"], r["ct"], r["signed"], *r["yrs"])
        have = {key(r) for r in old}
        return bool(old) and len(sheet) >= 0.95 * len(old) and sum(key(r) in have for r in sheet) >= 0.95 * len(sheet)
    was = next((f"{os.path.basename(f)}/{fn}" for f in earlier(RAW)[:1] for fn in sorted(os.listdir(f))
                if fn.lower().endswith(".xlsx") and not fn.startswith("~") and same(f, fn)), None)
    return [(f'"{SHEET_NAME}" is last season\'s sheet ({was}) saved again: ' if was else f'"{SHEET_NAME}": ')
            + f'the {_y0} auction\'s results aren\'t on it (no BID contract with {_y0} under Contract Signed)']


def check_league(snap):
    """Fantrax's side of a new season: its new folder has no copy of the rosters to fall back on yet, and with the old
    league's id the site would go on with last season's teams."""
    if "--no-fantrax" in sys.argv or API.OFFLINE:
        return
    if not snap:
        raise SystemExit(f"Fantrax didn't give the league's rosters, and there is no earlier copy for {sy(0)} to go on with: the site stays "
                         "as it was, and the next refresh tries again")
    year = (snap.get("league") or {}).get("season")
    if isinstance(year, int) and year < _y0 and not FX.LEAGUE_SERVER:
        new = snap.get("newer") or {}
        raise SystemExit(f'"fantraxLeagueId" is still the {year}-{str(year + 1)[2:]} league\'s, so the site stays as it was: '
                         + (f'put {new["leagueId"]} there' if new.get("leagueId") else f"Fantrax doesn't list a {sy(0)} league yet") + f" {CHECKLIST}")


def check_schedule():
    """The league's schedule as pasted: this season's, whole, and with the playoffs the settings have."""
    try:
        weeks, games = load_h2h()
        first = weeks[0]["start"]
    except (AttributeError, IndexError, KeyError, TypeError, ValueError):
        return ["h2h_schedule_fantrax.txt can't be read (it needs Fantrax's lines: \"Scoring Period 1\", the dates in brackets, one line a matchup)"]
    if not f"{_y0}-07" < first < f"{_y0 + 1}":
        return [f"{RAW_NAME}/h2h_schedule_fantrax.txt starts on {first}: that's another season's schedule"]
    reg, po = [w["n"] for w in weeks if not w["po"]], [w["n"] for w in weeks if w["po"]]
    for n in reg:
        teams = [t for g in games if g[0] == n for t in g[1:]]
        if len(teams) != len(GMS) // 2 * 2 or len(set(teams)) != len(teams):
            return [f"h2h_schedule_fantrax.txt: week {n} has {len(teams) // 2} matchups for {len(GMS)} teams"]
    want = (CFG.get("playoffs") or {}).get("weeks")
    if want and want != po:
        return ['the playoffs are weeks ' + ", ".join(map(str, want)) + ' in the settings ("playoffs", "weeks") and '
                + (", ".join(map(str, po)) if po else "missing") + " in h2h_schedule_fantrax.txt"]
    return []


# ----------------------------------------------------------------------------- raw loaders
def read_csv(name):
    with open(os.path.join(RAW, name), encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def fx_name(what, k):
    """The preseason Fantrax export for season k, by its season: fx_name("Skaters_Official", -1) is
    "...Skaters_Official2526.csv" in 2026-27. A raw folder with exactly one "...Skaters_Official*.csv" under another
    number (last season's file name kept) is read too."""
    pre = "Fantrax-Players-Dynasty Puck_" + what
    name = f"{pre}{(_y0 + k) % 100:02d}{(_y0 + k + 1) % 100:02d}.csv"
    if not os.path.exists(os.path.join(RAW, name)):
        same = [f for f in sorted(os.listdir(RAW)) if f.startswith(pre) and f.endswith(".csv")]
        if len(same) == 1:
            return same[0]
    return name


def fx_csv(what, k):
    name = fx_name(what, k)
    if not name.endswith(f"{(_y0 + k) % 100:02d}{(_y0 + k + 1) % 100:02d}.csv"):
        log(f"  ~ no {what} export numbered for {sy(k)}; reading {name}")
    return read_csv(name)


def load_fantrax():
    so = fx_csv("Skaters_Official", -1)
    sp = {r["ID"]: r for r in fx_csv("Skaters_Projected", 0)}
    go = fx_csv("Goalies_Official", -1)
    gp = {r["ID"]: r for r in fx_csv("Goalies_Projected", 0)}
    players = {}
    for rows, proj, kind in ((so, sp, "S"), (go, gp, "G")):
        for r in rows:
            pid = r["ID"]
            if pid in players:  # a player listed as both skater and goalie (F,G) -> keep the first
                continue
            p = proj.get(pid, {})
            status = r["Status"].strip()
            waiver = "small" in status or status.startswith("W <")
            gm = None if (status == "FA" or waiver) else status
            pos = r["Prim Pos"].strip() or r["Position"].strip()
            if kind == "G":
                pos = "G"
            rec = {
                "id": pid, "n": r["Player"].strip(), "t": r["Team"].strip(), "pos": pos,
                "fd": 1 if r["Position"].strip() == "F,D" else 0, "gm": gm, "wv": 1 if waiver else 0,
                "ct": r["Contract"].strip(), "sal": int(num(r["Salary"])), "fxage": int(num(r["Age"])),
                "rk": 1 if r.get("Rookie", "").strip() == "R" else 0,
                "fx": [num(r["Score"]), int(num(r["RkOv"])), int(num(r["Ros"]))],
                "fxp": [num(p.get("Score")), int(num(p.get("RkOv"))), int(num(p.get("Ros")))],
                "kind": kind,
            }
            if kind == "S":
                rec["s25"] = [num(r[c]) for c in ("GP", "Pt-D", "G", "A", "PIM", "SOG", "STP", "Hit", "Blk", "Tk", "Cor")]
                rec["p26"] = [num(p.get(c)) for c in ("GP", "Pt-D", "G", "A", "PIM", "SOG", "STP", "Hit", "Blk", "Tk", "Cor")]
                # sanity: 2G+A column must equal 2*G + A
                if abs(num(r["2G+A"]) - (2 * num(r["G"]) + num(r["A"]))) > 0.5:
                    log(f"  ! 2G+A mismatch (2025-26) {rec['n']}")
                if p and abs(num(p.get("2G+A")) - (2 * num(p.get("G")) + num(p.get("A")))) > 1.01:
                    log(f"  ! 2G+A mismatch (proj) {rec['n']}")
            else:
                rec["s25"] = [num(r[c]) for c in ("GP", "W", "GAA", "SV%", "SHO")]
                rec["p26"] = [num(p.get(c)) for c in ("GP", "W", "GAA", "SV%", "SHO")]
            players[pid] = rec
    fill_projected_sv(players)
    return players


def fill_projected_sv(players):
    """Fantrax's projection file sometimes gives a goalie games and a GAA but a save % of .000 (Varlamov, 2026-27).
    Fill it from the straight line of projected SV% on projected GAA across the other projected goalies (model fill,
    flagged p['svFill']), so the value model and the in-season blend don't read a .000 goalie."""
    ok = [p["p26"] for p in players.values() if p["kind"] == "G" and p["p26"][0] >= 10 and 0.8 < p["p26"][3] < 1 and p["p26"][2] > 0]
    bad = [p for p in players.values() if p["kind"] == "G" and p["p26"][0] > 0 and p["p26"][2] > 0 and not p["p26"][3]]
    if not bad or len(ok) < 10:
        return
    mx = sum(r[2] for r in ok) / len(ok)
    my = sum(r[3] for r in ok) / len(ok)
    b = sum((r[2] - mx) * (r[3] - my) for r in ok) / sum((r[2] - mx) ** 2 for r in ok)
    for p in bad:
        p["p26"][3] = round(my + b * (p["p26"][2] - mx), 3)
        p["svFill"] = 1
        log(f"  ! {p['n']}: projected SV% was .000 in the Fantrax file; filled {p['p26'][3]:.3f} from his projected GAA "
            f"(line over {len(ok)} goalies: SV% = {my:.3f} {b:+.4f} x (GAA - {mx:.2f}))")


def apply_adp(players, offline=False):
    """Fantrax ADP (average draft position across Fantrax NHL drafts; public API getAdp) -> p['adp'] for players
    drafted on average before pick FX.ADP_MAX. A market signal next to our values, not part of any model."""
    rows = None if offline else FX.cached("getAdp?sport=NHL", "fantrax_adp")
    saved = FX._load(FX.ADP_FILE, None)
    if rows:
        m = FX.adp_map(rows)
        if len(m) >= 50:   # keep the last good list: Fantrax can refuse (no key) or go down, and ADP then stays put
            os.makedirs(FX.DIR, exist_ok=True)
            with open(FX.ADP_FILE, "w", encoding="utf-8") as f:
                json.dump({"fetched": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "adp": m}, f, indent=0, sort_keys=True)
    elif saved and saved.get("adp"):
        m, rows = saved["adp"], list(saved["adp"])
        log(f"Fantrax ADP: no answer from Fantrax; using the list saved {saved.get('fetched', '?')[:10]}")
    else:
        log("Fantrax ADP: none" + (" (offline)" if offline else ""))
        return
    n = 0
    for fid, a in m.items():
        p = players.get(f"*{fid}*")
        if p is not None:
            p["adp"] = a
            n += 1
    log(f"Fantrax ADP: {n} players drafted on average before pick {FX.ADP_MAX} (of {len(rows)} listed)")


def apply_fantrax(players, snap):
    """Live Fantrax rosters override the CSV exports' owner / contract / salary, and add each player's lineup slot."""
    if not snap:
        log("Fantrax sync: no snapshot; rosters come from the CSV exports only")
        return
    zero_s, zero_g = [0.0] * 11, [0.0] * 5
    ch, seen = Counter(), set()
    src = "league server" if snap.get("source") == "league-server" else "Fantrax"
    waivers = {f"*{i}*" for i in snap.get("waivers", [])}
    for fid, r in snap["rosters"].items():
        key = f"*{fid}*"
        p = players.get(key)
        if p is None:
            meta = snap["names"].get(fid)
            if not meta:
                log(f"  ! {src} roster id {fid} ({r['gm']}) has no name; skipped")
                continue
            n = meta["n"] or fid
            if "," in n:
                last, first = n.split(",", 1)
                n = f"{first.strip()} {last.strip()}"
            g = r["pos"] == "G"
            p = {"id": key, "n": n, "t": meta.get("t") or "", "pos": pos_group(r["pos"]), "fd": 0, "gm": None, "wv": 0,
                 "ct": r["ct"], "sal": r["sal"], "fxage": 0, "rk": 0, "fx": [0, 0, 0], "fxp": [0, 0, 0],
                 "kind": "G" if g else "S", "s25": list(zero_g if g else zero_s), "p26": list(zero_g if g else zero_s),
                 "fxnew": 1}
            players[key] = p
            ch["new"] += 1
            log(f"  + on a {src} roster but not in the CSV exports: {n} ({r['gm']}, {r['ct']} ${r['sal'] / 1e6:.2f}M)")
        seen.add(key)
        if p["gm"] != r["gm"]:
            ch["owner"] += 1
            log(f"  > {p['n']}: {p['gm'] or 'FA'} -> {r['gm']} ({src})")
        elif p["ct"] != r["ct"] or p["sal"] != r["sal"]:
            ch["contract"] += 1
            log(f"  > {p['n']} ({r['gm']}): {p['ct']} ${p['sal'] / 1e6:.2f}M -> {r['ct']} ${r['sal'] / 1e6:.2f}M ({src})")
        p.update(gm=r["gm"], ct=r["ct"], sal=r["sal"], wv=0, fs=r["slot"])
        if isinstance(r.get("cy"), list):  # the league server: the app holds every contract's years (no contract sheet)
            p["lc"] = {"y": r["cy"], "term": r.get("term"), "signed": r.get("signed")}
    for key, p in players.items():
        if key not in seen:
            if p["gm"]:
                ch["dropped"] += 1
                log(f"  < {p['n']}: dropped by {p['gm']} since the CSV export ({src})")
                p["gm"] = None
            p["wv"] = 1 if key in waivers else 0
    for fid, e in snap.get("elig", {}).items():
        p = players.get(f"*{fid}*")
        if p and p["pos"] != "G":
            p["fd"] = 1 if set(e.split(",")) >= {"F", "D"} else 0
    log(f"{src[0].upper() + src[1:]} sync ({snap['fetched']}): {len(snap['rosters'])} rostered; changes vs CSV: {dict(ch) or 'none'}")


def cell(v):
    """A cell of the contract sheet; a number kept as text ("2027", "4.5", "$4,500,000": a column formatted as text, or pasted
    into one) is that number. As text a salary counted as no salary at all, and a year as unknown."""
    if isinstance(v, str):
        s = v.strip().replace("$", "")
        return float(s.replace(",", "")) if re.fullmatch(r"(\d+|\d{1,3}(,\d{3})+)(\.\d+)?", s) else v
    return v


def year_cell(v):
    """Contract Signed: a year, also written as text or as the day it was signed; a cell with 2027 in it that is formatted as a
    date reads as July 1905."""
    if isinstance(v, dt.datetime):
        return v.year if v.year >= 2000 else (v - dt.datetime(1899, 12, 30)).days
    return cell(v)


def sheet_rows(wb):
    """(every contract of the sheet's main tab, what the build report says about odd cells)"""
    rows = [r for r in wb["Contract Sheet"].iter_rows(values_only=True)]
    hdr = [str(h) if h else "" for h in rows[0]]
    idx = {h: i for i, h in enumerate(hdr)}
    sheet, notes = [], []
    for r in rows[1:]:
        if not r[0]:
            continue
        yrs = []
        for y in [sy(-1)] + YEARS:
            v = cell(r[idx[y]]) if y in idx else None
            if isinstance(v, (int, float)):
                yrs.append(round(float(v), 3))
            elif v:
                yrs.append(str(v).strip())
            else:
                yrs.append(None)
        signed = year_cell(r[7])
        if signed is not None and not (isinstance(signed, (int, float)) and float(signed).is_integer() and 2000 <= signed <= 2100):
            # the cell isn't a year (the 2026-27 sheet has six 1-year BID deals with numbers like 66.92 there, which
            # left them out of the auction model). A BID deal with no 2025-26 salary that pays in 2026-27 was won in
            # the 2026 auction; anything else stays unknown
            fix = _y0 if r[6] == "BID" and not yrs[0] and isinstance(yrs[1], (int, float)) else None
            notes.append(f"  ~ contract sheet: {str(r[0]).strip()}'s Contract Signed is {signed!r}, not a year: "
                         + (f"{fix} (a BID deal first paid in {SEASON_LABEL})" if fix else "left unknown"))
            signed = fix
        sheet.append({
            "name": str(r[0]).strip(), "team": r[1], "pos": r[2], "gm": r[3], "age": cell(r[4]),
            "sal": cell(r[5]), "ct": r[6], "signed": signed, "term": cell(r[8]), "act27": bool(r[9]),
            "y2526": yrs[0], "yrs": yrs[1:],
        })
    return sheet, notes


def load_contracts():
    import openpyxl
    import warnings
    warnings.filterwarnings("ignore")
    wb = openpyxl.load_workbook(os.path.join(RAW, SHEET_NAME), data_only=True)
    sheet, notes = sheet_rows(wb)
    for m in notes:
        log(m)
    check_columns(sheet)
    # next summer's offseason action (extension price table). A new season's sheet made by copying last year's has no such
    # tab yet: the list is then every contract on the sheet with RFA rights ending next summer (the pages price them
    # with the league's formulas either way)
    def tab(name):
        if name not in wb.sheetnames:
            return []
        ar = [r for r in wb[name].iter_rows(values_only=True)]
        h = [str(x) if x else "" for x in ar[1]] if len(ar) > 1 else []
        return [dict(zip(h, r)) for r in ar[2:] if r[0]]

    def ext(d):
        return [d.get("1-Yr Extension Cap"), d.get("2-Yr"), d.get("3-Yr"), d.get("4-Yr"), d.get("5-Yr"), d.get("6-Yr")]
    act = [{
        "name": d["Player"], "team": d["Team"], "pos": d["Position"], "gm": d["GM"], "age": next((v for k, v in d.items() if k.startswith("Age")), None),
        "sal": d["Salary"], "ct": d["Contract"], "signed": d["Contract Signed"], "term": d["Term Length"],
        "y2728": d.get(sy(1)), "decision": d.get("Decision"), "ext": ext(d),
    } for d in tab(f"{_y0 + 1} Offseason Action")]
    if not act:
        for r in sheet:
            if r["gm"] and r["ct"] != "MNR" and r["yrs"][1] == "RFA" and isinstance(r["yrs"][0], (int, float)):
                r["act27"] = True
                act.append({"name": r["name"], "team": r["team"], "pos": r["pos"], "gm": r["gm"], "age": r["age"], "sal": r["sal"],
                            "ct": r["ct"], "signed": r["signed"], "term": r["term"], "y2728": "RFA", "decision": None, "ext": [None] * 6})
        log(f"  ~ contract sheet: no '{_y0 + 1} Offseason Action' tab with players in it: {len(act)} deals ending in RFA rights next summer listed from the main tab")
    # last summer's (kept as last year's sheet had it, "Salary", or as the 2026 tab has it, "Current Salary")
    hist = [{"name": d["Player"], "team": d.get("Team"), "pos": d.get("Position"), "gm": d.get("GM"),
             "sal": d.get("Current Salary", d.get("Salary")), "ct": d.get("Current Contract", d.get("Contract")), "to": d.get(SEASON_LABEL),
             "decision": d.get("Decision"), "ext": ext(d)} for d in tab(f"{_y0} Offseason Action")]
    return sheet, act, hist


def check_columns(sheet):
    """A contract signed this summer ends in its Contract Signed year + Term Length (true of every row on the 2026-27
    sheet). When most of this summer's rows end in another season, they were pasted a column off: the build stops, so
    the site keeps its last good data instead of showing every new salary in the wrong years."""
    new = [r for r in sheet if r["signed"] == _y0 and r["ct"] in ("BID", "RFA1", "ELC1") and isinstance(r["term"], (int, float)) and 1 <= r["term"] <= 6]
    off = []
    for r in new:
        last = max([k for k, v in enumerate([r["y2526"]] + r["yrs"]) if isinstance(v, (int, float)) and v > 0], default=None)
        if last is None or last != r["term"]:   # (column 0 is last season, so a deal from this season ends in column `term`)
            off.append((r, None if last is None else last - int(r["term"])))
    for r, k in off[:12]:
        log(f"  ! contract sheet: {r['name']} signed in {_y0} for {r['term']:.0f} year(s), but his salaries don't end in {sy(int(r['term']) - 1)}")
    if len(off) >= 3 and len(off) > len(new) / 2:
        raise SystemExit(f"! {SHEET_NAME}: {len(off)} of the {len(new)} contracts signed in {_y0} have their salaries in the wrong season columns. "
                         f"Paste them again so the first pasted season is under the right heading (the auction room's Results page has "
                         f"\"Contract sheet's first season column\"). The site keeps its last good data until then.")


def pick_row(p, rows):
    """The contract sheet row that holds a player's contract now. With several, in this order: his position, a deal that
    pays this season, the salary and contract type Fantrax has, the latest signed, his team, the lowest on the sheet.
    Older deals of his are marked `old`: cap_penalties() still counts one that was dropped with years left."""
    if len(rows) < 2:
        return rows[0] if rows else None

    def pays(r):
        return isinstance(r["yrs"][0], (int, float))

    def key(i):
        r = rows[i]
        return (r["pos"] == p["pos"], pays(r), pays(r) and r["ct"] == p["ct"] and abs(r["yrs"][0] - p["sal"] / 1e6) < 0.001,
                r["signed"] or 0, r["gm"] == p["gm"], i)
    best = rows[max(range(len(rows)), key=key)]
    for r in rows:
        if r is not best and r["pos"] == best["pos"] and (r["signed"] or 0) < (best["signed"] or 0):
            r["old"] = True
    return best


def same_deal(p, r):
    """Whether a contract sheet row is the deal the player is on now: his team's, or the player was traded with his
    contract (same type and current salary). A free-agent pickup (FA on Fantrax) never holds an auction or RFA deal: his
    own team can drop him and pick him up again, and the old years don't come back with him."""
    if not r or (p["gm"] and p["ct"] == "FA" and r["ct"] != "FA"):
        return False
    return (r["gm"] == p["gm"] or not p["gm"] or (
        r["ct"] == p["ct"] and isinstance(r["yrs"][0], (int, float)) and abs(r["yrs"][0] - p["sal"] / 1e6) < 0.001))


def load_h2h():
    path = os.path.join(RAW, "h2h_schedule_fantrax.txt")
    weeks, games = [], []
    cur = None
    months = {m: i for i, m in enumerate(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], 1)}

    def pdate(s):
        m = re.match(r"\w{3} (\w{3}) (\d+), (\d{4})", s.strip())
        return dt.date(int(m.group(3)), months[m.group(1)], int(m.group(2))).isoformat()

    for line in open(path, encoding="utf-8"):
        line = line.strip()
        m = re.match(r"Scoring Period (\d+)", line)
        m2 = re.match(r"Playoffs - Round (\d+)", line)
        if m or m2:
            n = int(m.group(1)) if m else max([w["n"] for w in weeks if not w["po"]] or [24]) + int(m2.group(1))
            cur = {"n": n, "po": 0 if m else int(m2.group(1))}
            weeks.append(cur)
            continue
        m = re.match(r"\((.+?) - (.+?)\)", line)
        if m and cur is not None and "start" not in cur:
            cur["start"], cur["end"] = pdate(m.group(1)), pdate(m.group(2))
            continue
        if " vs " in line and cur and not cur["po"]:
            a, h = [x.strip() for x in line.split(" vs ")]
            games.append([cur["n"], team_code(a), team_code(h)])
    return weeks, games


# ----------------------------------------------------------------------------- NHL data
def nhl_history():
    """Per NHL player id: {season: row} for skaters and goalies from the bulk stats reports."""
    sk, gk, bios = defaultdict(dict), defaultdict(dict), {}
    for s in HIST_SEASONS:
        rows = skater_rows(*[{r["playerId"]: r for r in API.stats_report("skater", rep, s)}
                             for rep in ("summary", "realtime", "summaryshooting", "timeonice")])
        for r in API.stats_report("skater", "bios", s):
            bios[r["playerId"]] = {"name": r["skaterFullName"], "dob": r["birthDate"], "pos": r["positionCode"],
                                   "team": r.get("currentTeamAbbrev"), "sh": r.get("shootsCatches"),
                                   "ht": r.get("height"), "wt": r.get("weight"), "nat": r.get("nationalityCode"),
                                   "dr": [r.get("draftYear"), r.get("draftRound"), r.get("draftOverall")]}
        for pid, row in rows.items():
            sk[pid][s] = row
        for r in API.stats_report("goalie", "bios", s):
            bios[r["playerId"]] = {"name": r["goalieFullName"], "dob": r["birthDate"], "pos": "G",
                                   "team": r.get("currentTeamAbbrev"), "sh": r.get("shootsCatches"),
                                   "ht": r.get("height"), "wt": r.get("weight"), "nat": r.get("nationalityCode"),
                                   "dr": [r.get("draftYear"), r.get("draftRound"), r.get("draftOverall")]}
        for pid, row in goalie_rows(API.stats_report("goalie", "summary", s)).items():
            gk[pid][s] = row
    return sk, gk, bios


def name_index(bios):
    """Index every NHL player we know about: bulk bios + 2026-27 rosters + team prospect lists."""
    idx = defaultdict(list)
    known = {}

    def add(pid, name, pos, team, dob, src):
        pid = int(pid)
        if pid in known:
            if team and not known[pid].get("team26") and src != "bios":
                known[pid]["team26"] = team
            return
        known[pid] = {"id": pid, "name": name, "pos": pos_group(pos), "team": team, "dob": dob, "src": src,
                      "team26": team if src != "bios" else None}
        idx[norm_name(name)].append(pid)

    known["_gone"] = 0   # lists that didn't come
    for t in API.NHL_TEAMS:
        for src, fn in (("roster", API.roster), ("prospects", API.prospects)):
            d = fn(t) or {}
            known["_gone"] += src == "roster" and not d.get("forwards")
            for grp in ("forwards", "defensemen", "goalies"):
                for r in d.get(grp, []):
                    add(r["id"], r["firstName"]["default"] + " " + r["lastName"]["default"], r.get("positionCode"),
                        t, r.get("birthDate"), src)
    for pid, b in bios.items():
        add(pid, b["name"], b["pos"], b.get("team"), b.get("dob"), "bios")
    return idx, known


def match_player(p, idx, known, used):
    key = norm_name(p["n"])
    grp = "G" if p["pos"] == "G" else ("D" if p["pos"] == "D" else "F")
    cands = [known[i] for i in idx.get(key, [])]
    if not cands:  # try last name + first initial
        ln, fi = last_key(p["n"])
        cands = [k for k in known.values() if last_key(k["name"]) == (ln, fi) and first_ok(k["name"], p["n"])]

    def score(k):
        s = 0
        if k["pos"] == grp or (p["fd"] and k["pos"] in ("F", "D")):
            s += 3
        if p["t"] and (k.get("team26") == p["t"] or k.get("team") == p["t"]):
            s += 3
        a = age_on(k.get("dob")) if k.get("dob") else None
        if a is not None and p["fxage"] and abs(a - p["fxage"]) <= 1.2:
            s += 2
        if k["id"] in used:
            s -= 5
        return s

    if cands:
        best = max(cands, key=score)
        if score(best) >= 3:
            return best["id"], "index"
    # fall back to the NHL search API
    def best_of(res):
        best, bs = None, -9
        for r in res:
            k = {"id": int(r["playerId"]), "name": r["name"], "pos": pos_group(r.get("positionCode")),
                 "team": r.get("teamAbbrev") or r.get("lastTeamAbbrev"), "team26": r.get("teamAbbrev"), "dob": None}
            s = score(k) + (2 if norm_name(r["name"]) == key else 0) + (1 if r.get("active") else 0)
            if s > bs:
                best, bs = k, s
        return best, bs

    best, bs = best_of(API.search_player(strip_accents(p["n"])) or [])
    if bs < 5:  # e.g. "Alexei" vs "Aleksei": search by last name, then compare canonical first names
        res = [r for r in API.search_player(norm_name(p["n"]).split()[-1]) or [] if first_ok(r["name"], p["n"])]
        best, bs = best_of(res)
    if best and bs >= 5:
        return best["id"], "search"
    return None, None


def season_str(s):
    s = int(s)
    return f"{s // 10000}-{str(s % 10000)[2:]}"


# ----------------------------------------------------------------------------- Tk / Cor model
def ols(X, y):
    """Least squares via normal equations (tiny problems only)."""
    n = len(X[0])
    A = [[0.0] * n for _ in range(n)]
    b = [0.0] * n
    for xi, yi in zip(X, y):
        for i in range(n):
            b[i] += xi[i] * yi
            for j in range(n):
                A[i][j] += xi[i] * xi[j]
    for i in range(n):  # ridge epsilon for stability
        A[i][i] += 1e-6
    # gaussian elimination
    M = [row[:] + [b[i]] for i, row in enumerate(A)]
    for c in range(n):
        piv = max(range(c, n), key=lambda r: abs(M[r][c]))
        M[c], M[piv] = M[piv], M[c]
        for r in range(n):
            if r != c and M[c][c]:
                f = M[r][c] / M[c][c]
                for k in range(c, n + 1):
                    M[r][k] -= f * M[c][k]
    return [M[i][n] / M[i][i] for i in range(n)]


def r2(X, y, beta):
    pred = [sum(a * b for a, b in zip(x, beta)) for x in X]
    my = sum(y) / len(y)
    ss = sum((a - my) ** 2 for a in y)
    se = sum((a - b) ** 2 for a, b in zip(y, pred))
    return 1 - se / ss if ss else 0


SHRINK_MU = {}   # per category: the average blended rate per game the ROS_SHRINK pull goes toward (season_to_date)
COR_FIT = {}    # how well the Cor translation fits last season's (r2; Rules & Methods shows it)
TK_LEVEL = {}   # league takeaways per skater-game by season (filled by project_tk_cor)
TK_ENV_K = 500   # skater-games: this season's takeaway level is pulled toward last season's only on the first night or two


def project_tk_cor(players, sk):
    """Project 2026-27 Tk and Cor (Fantrax gives 0 for both).

    1. Cor translation: Fantrax Cor (2025-26, actual) ~ a*5v5 SAT diff + b*PP min + c*SH min, fitted on 2025-26.
       Applied to 2022-23..2024-25 NHL data to estimate the Fantrax-equivalent Cor of earlier seasons.
    2. Role prior: per-GP Tk and Cor regressed on per-GP G, A, SOG, Hit, Blk, PIM, STP (by F/D) on 2025-26 actuals,
       then applied to each player's 2026-27 Fantrax projection.
    3. Marcel blend: weights 1.0/0.8/0.6 for 2025-26/2024-25/2023-24 (Cor 1.0/0.3/0.1), shrunk toward the role
       prior with k=30 GP (Tk) and k=40 GP (Cor). Projection = blended per-GP rate x projected 2026-27 GP.
       Older seasons' takeaways are first scaled to the 2025-26 league level (the NHL's 2024-25 tracking change).
    """
    fit_rows = []
    for p in players.values():
        if p["kind"] != "S" or not p.get("nhl"):
            continue
        h = sk.get(p["nhl"], {}).get(sid(-1))
        if h and h["gp"] >= 10 and p["s25"][0] >= 10 and abs(h["gp"] - p["s25"][0]) <= 2:
            fit_rows.append((p, h))
    X = [[h["sat"], h["pp"], h["shtoi"], h["gp"]] for p, h in fit_rows]
    y = [p["s25"][10] for p, h in fit_rows]
    beta_cor = ols(X, y)
    COR_FIT["r2"] = round(r2(X, y, beta_cor), 3)
    log(f"Cor translation (n={len(X)}): Cor = {beta_cor[0]:.3f}*SAT5v5 + {beta_cor[1]:.3f}*PPmin + "
        f"{beta_cor[2]:.3f}*SHmin + {beta_cor[3]:.3f}*GP   R^2={COR_FIT['r2']:.3f}")
    tk_match = sum(1 for p, h in fit_rows if abs(h["tk"] - p["s25"][9]) <= 1)
    log(f"Tk check: Fantrax {sy(-1)} Tk equals NHL takeaways (+-1) for {tk_match}/{len(fit_rows)} matched skaters")

    def cor_est(h):   # a this-season row counted from play-by-play (SB.count_cor) carries its Cor in "corx"
        if "corx" in h:
            return h["corx"]
        return beta_cor[0] * h["sat"] + beta_cor[1] * h["pp"] + beta_cor[2] * h["shtoi"] + beta_cor[3] * h["gp"]

    # role prior per position group
    priors = {}
    for grp in ("F", "D"):
        rows = [p for p in players.values() if p["kind"] == "S" and p["pos"] == grp and p["s25"][0] >= 20]
        Xr = [[1, p["s25"][2] / p["s25"][0], p["s25"][3] / p["s25"][0], p["s25"][5] / p["s25"][0],
               p["s25"][7] / p["s25"][0], p["s25"][8] / p["s25"][0], p["s25"][4] / p["s25"][0],
               p["s25"][6] / p["s25"][0]] for p in rows]
        btk = ols(Xr, [p["s25"][9] / p["s25"][0] for p in rows])
        bco = ols(Xr, [p["s25"][10] / p["s25"][0] for p in rows])
        priors[grp] = (btk, bco)
        log(f"Role prior {grp} (n={len(rows)}): Tk/GP R^2={r2(Xr, [p['s25'][9] / p['s25'][0] for p in rows], btk):.2f}, "
            f"Cor/GP R^2={r2(Xr, [p['s25'][10] / p['s25'][0] for p in rows], bco):.2f}")

    W = {sid(-1): 1.0, sid(-2): 0.8, sid(-3): 0.6}
    # Corsi is an on-ice stat that follows the team and linemates, so older seasons count for much less (backtested
    # 2026-12-12, tools/research/cor_proj.js: 1/0.3/0.1 cut the per-game error 3.5% on the 2024-25 and 2025-26 targets
    # and 2.7% on this season's games to Dec 11; takeaways keep 1/0.8/0.6 and K 30, within 1% of the best on six
    # seasons in tools/research/tk_proj.py).
    W_COR = {sid(-1): 1.0, sid(-2): 0.3, sid(-3): 0.1}
    K_TK, K_COR = 30.0, 40.0
    # Takeaways are on a different scale before 2024-25: the NHL changed how they are tracked (league takeaways per
    # skater-game 0.39-0.41 in 2021-24, 0.27 in 2024-25, 0.26 in 2025-26, while giveaways doubled the same year), so
    # each older season is scaled to the 2025-26 level before blending (found 2026-12-12: unscaled, 2023-24 counted
    # 50% high and weekly Tk projections ran 19% over actual).
    for s_ in W:
        rows = [r[s_] for r in sk.values() if s_ in r]
        gp_ = sum(r["gp"] for r in rows)
        TK_LEVEL[s_] = round(sum(r["tk"] for r in rows) / gp_, 4) if gp_ else 0
    ref = TK_LEVEL.get(sid(-1)) or 0
    tk_era = {s_: (ref / v if ref and v else 1.0) for s_, v in TK_LEVEL.items()}
    log("Tk tracking change: league takeaways per skater-game " + ", ".join(f"{s_}: {v:.3f}" for s_, v in sorted(TK_LEVEL.items()))
        + "; older seasons scaled x" + ", x".join(f"{tk_era[s_]:.2f}" for s_ in sorted(tk_era)))
    for p in players.values():
        if p["kind"] != "S":
            continue
        pr = p["p26"]
        gp = pr[0]
        grp = "D" if p["pos"] == "D" else "F"
        btk, bco = priors[grp]
        if gp > 0:
            x = [1, pr[2] / gp, pr[3] / gp, pr[5] / gp, pr[7] / gp, pr[8] / gp, pr[4] / gp, pr[6] / gp]
        else:
            s = p["s25"]
            x = [1] + ([s[2] / s[0], s[3] / s[0], s[5] / s[0], s[7] / s[0], s[8] / s[0], s[4] / s[0], s[6] / s[0]] if s[0] else [0] * 7)
        prior_tk = max(0.0, sum(a * b for a, b in zip(x, btk)))
        prior_cor = sum(a * b for a, b in zip(x, bco))
        num_tk = num_cor = den = den_cor = 0.0
        hist = sk.get(p.get("nhl"), {}) if p.get("nhl") else {}
        for s, w in W.items():
            h, wc = hist.get(s), W_COR[s]
            if s == sid(-1) and p["s25"][0] > 0:  # use Fantrax's own 2025-26 numbers
                num_tk += w * p["s25"][9]
                num_cor += wc * p["s25"][10]
                den += w * p["s25"][0]
                den_cor += wc * p["s25"][0]
            elif h and h["gp"] > 0:
                num_tk += w * h["tk"] * tk_era[s]
                num_cor += wc * cor_est(h)
                den += w * h["gp"]
                den_cor += wc * h["gp"]
        rate_tk = (num_tk + K_TK * prior_tk) / (den + K_TK)
        rate_cor = (num_cor + K_COR * prior_cor) / (den_cor + K_COR)
        pr[9] = round(rate_tk * gp, 1)
        pr[10] = round(rate_cor * gp, 1)
        p["tkc"] = [round(rate_tk, 4), round(rate_cor, 3), round(prior_tk, 4), round(prior_cor, 3), round(den, 1),
                    round(den_cor, 1)]
    return beta_cor, cor_est


# ----------------------------------------------------------------------------- in season
ROS_SEASON = int(os.environ.get("DP_ROS_SEASON", SEASON_ID))   # override only to test with an old season
# rest-of-season blend: the preseason projection counts as k games of evidence per category. Fitted 2026-12-12 on
# this season (preseason projection + games to Oct 26 / Nov 9 / Nov 25 -> the per-game rate from then to Dec 11;
# docs/BUILD_NOTES.md "Rest-of-season blend backtest"): 1-4% lower error than the old hand-set values
ROS_K = {"PtD": 25, "G": 10, "A": 40, "PIM": 150, "SOG": 15, "STP": 30, "Hit": 20, "Blk": 45, "Tk": 20, "Cor": 50}
ROS_K_G = {"W": 20, "GAA": 20, "SV": 20, "SHO": 20}
# ... and fewer for a skater with little NHL history, whose preseason number is closer to a guess: k x (0.25 + 0.75 x his
# NHL games over the last three seasons / 120), all of k from 120 games on. Tested 2026-12-23 (tools/research/
# young_k.py), error against the same k for everyone: chosen on the locks of weeks 2-7, scored on weeks 9-12's locks and
# every game after them 0.993 (0.988-0.997); skaters under 120 games 0.977 (0.965-0.989); the same rule on 2024-25 and
# 2025-26 (a stand-in preseason projection) 0.986 and 0.985. Halving k for everyone is worse: veterans' numbers are good.
ROS_K_NEW = (0.25, 120)   # (1, 120): the same k for everyone, the rule until then
# goals evidence = 0.3 x goals so far + 0.7 x shots so far x his normal shooting % (goals / shots over the last three NHL
# seasons, pulled toward last season's rate for his position with SH_PRIOR shots: the Buy Low / Sell High norm). Shots
# carry most of the signal and goals are mostly shooting luck early on. Fitted 2026-12-12 (tools/research/
# ros_goals_backtest.py; same three splits): 3.6% lower goal error than goals only at k = 40, better in all three splits;
# backed by MoneyPuck's 2018-2025 season summaries (year-to-year, docs/BUILD_NOTES.md "Goals in the rest-of-season blend")
ROS_G_MIX = 0.3
# shots evidence = 0.5 x shots so far + 0.5 x all his shot attempts so far (blocked and wide ones too) x his normal share
# on net (his own share this season, pulled toward this season's share for his position with 200 attempts). Whether a try
# gets through is partly luck, how often he shoots isn't. Tested 2026-12-24 (tools/research/shot_attempts.py), squared
# error against shots only: this season on the site's own projection, games to Oct 26 / Nov 9 / Nov 23 against those to
# Dec 22 (548-577 skaters) 0.959 (0.942-0.975) / 0.970 (0.955-0.986) / 0.985 (0.973-0.997); four whole seasons (2022-23
# to 2025-26, games to Dec 21 against the rest, a stand-in preseason projection, 2,525 skater-seasons) 0.964
# (0.956-0.971), better in all four. The whole seasons alone would take attempts only and k = 8 (0.939 in the season left
# out), but on this season's projection that is no surer than shots only (0.966 / 0.981 / 0.997), so half and half, and
# ROS_K stays. Goals gain nothing from it this season (1.000-1.003) and keep his shots. Every pairing of the 12 finished
# weeks' lineups (pairs_check.py): the shots category's log loss 0.5538 -> 0.5492, the matchup's 0.5243 -> 0.5241.
# If the NHL's attempts don't come, shots alone count, the rule until then, and the build report says so.
ROS_SOG_ATT = (0.5, 200)   # None: shots only
# SH_PRIOR: the normal shooting % is pulled toward the league rate with this many shots. 120 until 2026-12-12; 300 fitted
# then on four seasons of next-season goals given shots (tools/research/edge_predict.py part A, 2,380 player-seasons:
# goal error 2.7% lower, lower in all four held-out halves, best 200-400; 800+ worse) and on this season's splits
# (ros_goals_backtest.py: 0.6% lower in all three). docs/BUILD_NOTES.md "Normal shooting %: a heavier pull".
SH_PRIOR = 300
# The blended rates are too spread out: regressing each player's per-game rate after a cutoff on his blended rate gives
# slopes under 1 (the players projected highest fall back more than projected, the lowest less). So each blended rate is
# pulled toward that category's average blended rate (games-so-far weighted; Pt-D over defensemen): rate' = average +
# s x (rate - average). Fitted 2026-12-12 on the same three splits as ROS_K (per-player squared error, best s at each
# cutoff): Cor 0.75-0.8 (error 1-4.5% lower; Cor is a shot-attempt differential, mostly about the team on the ice), Tk
# 0.7-0.75 (2-4%), PIM 0.75-0.8 (2-4%), SOG and Blk 0.85 (3-7%), A 0.8-0.9 (1-4%), Pt-D 0.8-0.95 (0-4%), STP 0.85-1.0
# (0-3%), G 0.9 with the shots mix (0-1%), Hit 1.0 (none). Re-scoring this season's 70 finished matchups with these
# values (each lineup lock's own data): log loss 0.5586 -> 0.5529, Brier 0.1665 -> 0.1636. Stronger values scored a
# little better there still (0.5509) but are past the per-player optimum, so they are not used.
# Fantrax Cor itself is exactly the translation of the NHL numbers (correlation 0.99999 over 2,463 player-weeks).
# Goalies the same way (fewer of them: 47-70 goalies with 3+ games after each cutoff): SV% best s 0.45-0.65 and SHO
# 0.3-0.35 at every cutoff (save % is mostly noise from year to year), W mixed (0.7-1.1), GAA none; conservative values
# used. Neutral on the 70-matchup re-score (0.5529 -> 0.5534); kept so goalies and skaters are pulled alike.
ROS_SHRINK_G = {"SV": 0.6, "SHO": 0.5}
ROS_SHRINK = {"PtD": 0.85, "G": 0.9, "A": 0.85, "PIM": 0.8, "SOG": 0.85, "STP": 0.9, "Hit": 1.0, "Blk": 0.85, "Tk": 0.75, "Cor": 0.8}
# ... and in six categories the average it is pulled toward is that of players with his ice time (2026-12-23): a line per
# position (forwards, defensemen) through the blended rates on ice time per game, all and power play, everyone with 3+
# games, weighted by games; a player with few games gets mostly the plain pull (3 games of it), one with none all of it. A
# third-liner is pulled toward third-liners, a first-liner toward first-liners, and the pull can be stronger (these
# values instead of ROS_SHRINK's). Error against the plain pull, tools/research/ros_refit.py, lineup locks of weeks 11-12
# scored on every game after them: Pt-D 0.976, G 0.982, A 0.987, SOG 0.976, STP 0.987, Tk 0.990; week by week from week 7:
# 0.985-0.994. Whole past seasons (tools/research/ros_past.py, 2023-24 to 2025-26, games to Nov 14 or Dec 21 against the
# rest of the season): 0.90-0.97, lower in 35 of 36. The values are halfway between what the two tests prefer (0.5-0.7
# this season, 0.6-0.9 over whole seasons). PIM, hits and Cor gain nothing and keep the plain pull; blocks gained in one
# past season and lost in two. docs/BUILD_NOTES.md "Toward players with his ice time".
ROS_ICE = {"PtD": 0.7, "G": 0.7, "A": 0.7, "SOG": 0.8, "STP": 0.7, "Tk": 0.7}   # {}: the plain pull, the rule until then
ROS_ICE_MIN = 3   # games: the line is fitted on players with this many, and a player's own ice time counts gp / (gp + 3)
# Shots and blocks: the preseason projections run high this season (players' SOG so far 0.95 of what their preseason
# rates said over the same games, Blk 0.97-0.98), so the preseason rate is scaled by that ratio (what the projected
# players have done so far / what their preseason rates said, with PROJ_LEVEL_K skater-games at the projected rate
# added so the first night can't swing it). Tested 2026-12-12 on the same three splits as ROS_K: SOG error 3.0 / 2.3 /
# 0.6% lower, Blk 2.1 / 2.3 / 2.1% lower. The same correction was neutral for G, A, Pt-D and Hit and hurt PIM and STP
# (both run 8-18% above projection early on and settle), so it is SOG and Blk only; Tk has its own (TK_LEVEL).
PROJ_LEVEL = ("SOG", "Blk")
PROJ_LEVEL_K = 500
# Goalies the same way: projected goalies have allowed 1.09x the goals per shot their preseason save % implies (league
# save % .891 against projections near .900) and 1.03x the goals per 60, so the preseason SV% and GAA are moved by
# those ratios (G_LEVEL_K: 500 shots / 1,000 minutes at the projected rate added). Tested 2026-12-12 on the same three
# splits (goalies with 3+ games after the cutoff, shot- and minute-weighted): SV% error 9.3 / 6.6 / 2.5% lower, GAA
# 1.9 / 1.4 / 0.5% lower; half weight about half the gain. W and SHO left alone (W 0.96-0.99, SHO too few to tell).
G_LEVEL_K = (500, 1000)
AVAIL_K = 20   # fallback only (a player with no weekly evidence file): preseason availability as k games of evidence
# Availability = the share of his team's remaining games a player plays. Evidence by fantasy week, the latest week
# weighted 1, the one before lam, then lam^2 ... The week in progress moves the earlier ones back only by the share of
# its team games already played: until 2026-12-24 it counted as a whole week from its first day, so on every Tuesday the
# evidence of a team that hadn't played yet was halved and its players' values jumped without a game (Victor Eklund's
# 0.80 -> 0.70 -> 0.74 on Dec 21-23). His next 7 days' games, every morning of Oct 20 - Dec 16: squared error 8% lower
# on Tuesdays, 2% over all days, no worse on any (docs/BUILD_NOTES.md). Weeks he spent on the injury list (IR/OUT) and missed games are left
# out (tonight's injuries are handled from the injury list itself); his preseason projected share (GP / 84) counts as
# k games; for skaters, being in tonight's Daily Faceoff lineup counts as one more game played (out of it: one missed).
# Fitted 2026-12-12 on this season (cutoffs after weeks 4-8, target = his GP over the next 1 / 2 weeks and the rest of
# the data, docs/BUILD_NOTES.md "Availability backtest"): for skaters healthy at the cutoff, squared GP error 40% lower
# for the next week or two and 32% lower to the end of the data than the old rule (k = 20 over all games, and no
# change at all for a player with no NHL games yet); 20-25% lower counting everyone; lower at every cutoff. Goalies
# (fewer of them, starts not lineups): k = 5, lam = 0.9, 13-20% lower.
AV_SK = {"k": 2, "lam": 0.5, "lineup": 1}
AV_G = {"k": 5, "lam": 0.9, "lineup": 0}
AV_PART = True           # the week in progress moves the older ones back by the share of its games played (False: as a whole week, the rule until then)
AV_WEEKS = 10            # weeks of evidence (0.5^10 < 0.1%; for goalies, 0.9^10 = 35%, ten weeks did as well as all twelve:
                         # tools/research/goalie_ros.py)
AV_DIR = os.path.join(RAW, "avail")
# a finished week is kept for good once it was read this many days after it ended. The NHL's report can miss a late game
# the first night: the build of 2026-12-14 04:15 UTC stored week 11 one game short for the 38 players in TBL @ STL on
# Dec 13, and every later build reused it (fourth data audit, 2026-12-18). The game logs re-read their last 3 days too.
AV_SETTLE = 3
GRAD_SK, GRAD_G = (CFG.get("graduation", {}).get(k, d) for k, d in (("skaterGP", 84), ("goalieGP", 42)))   # career NHL games
GL_DIR = os.path.join(RAW, "gamelog")   # tools/research/game_log.py: one file a day, each player's team in every game


def _gl_teams(start, end):
    """{nhl id: team} over a date range from the nightly game logs ("A,B" for a player who played for two teams). The
    NHL's summary report has no team, so this is how a traded player's weeks are measured against the team he played
    for. The logs are written after the build, so last night's games aren't there yet: a week's last day counts from
    the next build on."""
    teams = defaultdict(set)
    d = start
    while d <= end:
        path = os.path.join(GL_DIR, d.isoformat() + ".json")
        if os.path.exists(path):
            x = json.load(open(path, encoding="utf-8"))
            for k in ("s", "g"):
                for pid, r in (x.get(k) or {}).items():
                    if r and r[0]:
                        teams[pid].add(r[0])
        d += dt.timedelta(days=1)
    return {pid: ",".join(sorted(t)) for pid, t in teams.items()}


def _inj_out(status):
    return bool(re.search(r"\b(IR|LTIR|OUT|Injured)\b", status or "", re.I))


def _inj_dtd(status):
    return bool(re.search(r"\bDTD\b|day-to-day|game-time", status or "", re.I))


# Rest-of-season games (2026-12-12, docs/BUILD_NOTES.md "Rest-of-season games"): a player on tonight's injury list
# first misses the games his listing usually costs (tools/research/injury_return.py --write: how many of his team's
# games each listed player went on to miss, 77 nightly lists against the game logs, players projected for 40+ games),
# then plays his long-run share of the rest. The long-run share leaves out weeks he was day-to-day as well as weeks on
# IR/OUT, and has no lineup term (tools/research/ros_games.py). Listed players' squared error over the rest of the
# data: 48.3 games^2 before, 22.0 after (bias +3.9 -> -0.4 games); the others' 11.7 either way.
INJ_CURVES = os.path.join(RESEARCH, "injury_return.json")


def _inj_group(inj):
    """The return-curve group of p['inj'] (as tools/research/injury_return.py group(); a preseason label still on the
    list in season, like "In camp", falls back to the status). Contract holdouts are not injuries."""
    if not inj or (len(inj) > 4 and inj[4]):
        return None
    ret = (inj[2] or "").strip()
    if ret in ("Season", "Months", "Week-to-week", "Day-to-day"):
        return ret
    return {"IR": "IR (no estimate)", "LTIR": "IR (no estimate)", "OUT": "OUT (no estimate)",
            "DTD": "DTD (no estimate)"}.get((inj[0] or "").upper())


def _missed_in(curve, n):
    n = max(0, int(round(n)))
    return sum(curve[:n]) + (curve[-1] * (n - len(curve)) if n > len(curve) else 0)


def dfo_matcher(players, depth=None):
    """find(team, name, pos=None) -> the one player a Daily Faceoff name stands for, or None. Matches by NHL team
    (Fantrax's or the NHL's current) and normalized name first, then by name alone if only one player has it. Two
    players with one name (Vancouver's Elias Petterssons, F and D) are told apart by DFO's position group (F/D/G),
    from the listing or from depth.json's "pos" map (fifth data audit, 2026-12-18)."""
    by_tn, by_n = defaultdict(list), defaultdict(list)
    for p in players.values():
        k = norm_name(p["n"])
        for t in {p.get("t"), p.get("nt")}:
            if t:
                by_tn[(t, k)].append(p)
        by_n[k].append(p)
    dpos = {(t, nm): g for t, d in ((depth or {}).get("teams") or {}).items() for nm, g in (d.get("pos") or {}).items()}

    def grp(p):
        return "G" if p.get("kind") == "G" else pos_group(p.get("pos"))

    def pick(c, pos):
        if len(c) > 1 and pos:
            c = [p for p in c if grp(p) == pos]
        return c[0] if len(c) == 1 else None

    def find(team, name, pos=None):
        pos = pos or dpos.get((team, name))
        k = norm_name(name)
        c = by_tn.get((team, k), [])
        if c:
            return pick(c, pos)
        return pick(by_n.get(k, []), pos)
    return find


NROS = {}  # date of the NHL roster snapshot behind p["nros"] (meta.nrosDate)


def nhl_roster_flags(players, today):
    """Mark players with an NHL id who are on none of the 32 current NHL rosters (p["nros"] = 1), from the snapshot
    tools/research/nhl_moves.py saves each night (raw/<season>/rosters/last.json: the NHL's roster/{team}/current lists,
    injured players included). Pages use it so a junior, college or AHL player isn't shown his NHL club's games
    (sixth HQ usability test: Chase Reid, at Michigan State, listed Seattle's week). Returns the snapshot's date, or None
    when it is missing or more than 3 days old (then nothing is marked)."""
    path = os.path.join(RAW, "rosters", "last.json")
    try:
        with open(path, encoding="utf-8") as fh:
            snap = json.load(fh)
        d = dt.date.fromisoformat(snap["date"])
        on = {int(i) for ids in snap["teams"].values() for i in ids}
    except Exception as e:
        log(f"  ! NHL roster snapshot: {e}")
        return None
    if len(snap["teams"]) < 30 or abs((today - d).days) > 3:
        log(f"  ! NHL roster snapshot from {d} ({len(snap['teams'])} teams): not used")
        return None
    n = 0
    for p in players.values():
        p.pop("nros", None)
        if p.get("nhl") and int(p["nhl"]) not in on:
            p["nros"] = 1
            n += p["gm"] is not None
    log(f"NHL roster snapshot {d}: {len(on)} players on NHL rosters; {n} owned players on none")
    return d.isoformat()


def availability(players, sched, season_start, weeks, today):
    """({nhl id: availability}, {nhl id: long-run availability}) from weekly NHL games played (see AV_SK and INJ_CURVES).
    Completed weeks are stored in raw/<season>/avail/weeks.json (fetched once); the week in progress is fetched each
    build. Tonight's injury list is appended to raw/<season>/avail/injury_days.json (60+ days kept) so later builds know
    which weeks a player was hurt."""
    os.makedirs(AV_DIR, exist_ok=True)
    wpath, ipath = os.path.join(AV_DIR, "weeks.json"), os.path.join(AV_DIR, "injury_days.json")
    stored = json.load(open(wpath, encoding="utf-8")) if os.path.exists(wpath) else {}
    inj_days = json.load(open(ipath, encoding="utf-8")) if os.path.exists(ipath) else {}
    last = today - dt.timedelta(days=1)          # evidence through last night (an evening build ignores tonight)
    tday = (today - season_start).days
    reg = [w for w in weeks if not w.get("po") and dt.date.fromisoformat(w["start"]) <= last]
    if not reg:
        return {}, {}, {}
    gp, wteam, unsettled = {}, {}, []
    for w in reg:
        s, e = dt.date.fromisoformat(w["start"]), dt.date.fromisoformat(w["end"])
        done = e <= last
        key = str(w["n"])
        wteam[w["n"]] = _gl_teams(s, min(e, last))
        st = stored.get(key)
        # stored for good once read AV_SETTLE+ days after the week ended ("f": the build date that read it)
        if done and st and st.get("e") == w["end"] and st.get("f", "") >= (e + dt.timedelta(days=AV_SETTLE)).isoformat():
            gp[w["n"]] = st["gp"]
            continue
        unsettled.append(w["n"])
        e2 = min(e, last)
        rows = (API.range_report("skater", "summary", s.isoformat(), e2.isoformat(), max_age_days=0.02)
                + API.range_report("goalie", "summary", s.isoformat(), e2.isoformat(), max_age_days=0.02))
        if not rows:
            # nothing back (the API down): a stored copy of a finished week is still good
            gp[w["n"]] = st["gp"] if done and st and st.get("e") == w["end"] else {}
            continue
        g = {str(r["playerId"]): [r.get("gamesPlayed") or 0, r.get("teamAbbrevs") or ""] for r in rows}
        gp[w["n"]] = g
        if done and g:
            stored[key] = {"s": w["start"], "e": w["end"], "gp": g, "f": today.isoformat()}
    json.dump(stored, open(wpath, "w", encoding="utf-8"), separators=(",", ":"), sort_keys=True)
    # tonight's injury list joins the history (name, team, status) under today's date
    ijson = os.path.join(RESEARCH, "injuries.json")
    if os.path.exists(ijson):
        cur = json.load(open(ijson, encoding="utf-8"))
        inj_days[today.isoformat()] = [[it["name"], it.get("team", ""), it.get("status", ""), it.get("pos", "")]
                                       for it in cur.get("items", [])]
    cutoff = (today - dt.timedelta(days=200)).isoformat()
    inj_days = {d: v for d, v in inj_days.items() if d >= cutoff}
    json.dump(inj_days, open(ipath, "w", encoding="utf-8"), separators=(",", ":"), sort_keys=True)
    # which weeks each player spent on the injury list
    wk_of = {}
    for w in reg:
        d = dt.date.fromisoformat(w["start"])
        while d <= dt.date.fromisoformat(w["end"]):
            wk_of[d.isoformat()] = w["n"]
            d += dt.timedelta(days=1)
    dpath = os.path.join(RESEARCH, "depth.json")
    dep = json.load(open(dpath, encoding="utf-8")) if os.path.exists(dpath) else {}
    find, who = dfo_matcher(players, dep), {}
    hurt, dtd = defaultdict(set), defaultdict(set)
    for d, items in inj_days.items():
        if d in wk_of:
            for it in items:
                nm, team, st = it[0], it[1], it[2]
                ps = it[3] if len(it) > 3 else ""        # position group (F/D/G), kept since 2026-12-18
                key = (team, nm, ps)
                if key not in who:
                    p = find(team, nm, ps or None)
                    who[key] = p["id"] if p else None
                if not who[key]:
                    continue
                if _inj_out(st):
                    hurt[who[key]].add(wk_of[d])
                elif _inj_dtd(st):
                    dtd[who[key]].add(wk_of[d])
    # team games per fantasy week (games already played)
    tg, plan = {}, {}                                # and the whole week's games on the schedule
    for t, rows in sched.items():
        tg[t], plan[t] = Counter(), Counter()
        for r in rows:
            dd = (season_start + dt.timedelta(days=r[0])).isoformat()
            if dd in wk_of:
                plan[t][wk_of[dd]] += 1
                if r[0] < tday:
                    tg[t][wk_of[dd]] += 1
    depth_ok = set()
    if dep:
        for t, d in (dep.get("teams") or {}).items():
            upd = d.get("updated") or dep.get("updated") or ""
            if upd and (today - dt.date.fromisoformat(upd[:10])).days <= 4 and d.get("f1"):
                depth_ok.add(t)
    order = sorted(gp)[-AV_WEEKS:]

    def week_team(w, nid, row, team):
        """The team whose games a week is measured against: the one he played for that week (game logs), else the
        report's (empty since the NHL dropped it), else his team now. Two teams in a week: his team now, as before."""
        t = wteam.get(w, {}).get(str(nid)) or (row[1] if row else "")
        return t if t and "," not in t and t in tg else team

    # A game counts as evidence only once its player stats are in: the NHL's report can trail a late game by hours, and
    # until then every player in it looked like he had missed it (the 2026-12-22 06:07 UTC build: Carolina at Vegas not
    # in yet, and their regulars' median read 0.80-0.82 instead of 0.95-0.97). Some skater plays all of his team's games in a
    # week, so the busiest player's count is how many are in. Weeks read for good (AV_SETTLE) have them all.
    held = 0
    for w in unsettled:
        busy = Counter()
        for p in players.values():
            row = gp[w].get(str(p.get("nhl")))
            if row and row[0]:
                tt = week_team(w, p["nhl"], row, p.get("nt") or p.get("t"))
                busy[tt] = max(busy[tt], row[0])
        for t, c in tg.items():
            if c.get(w, 0) > busy[t]:
                held += c[w] - busy[t]
                c[w] = busy[t]
    if held:
        log(f"Availability: {held} team games not in the NHL's player stats yet, left out until they are")

    out, out_long, out_inj, n_ev, n_zero = {}, {}, {}, 0, 0
    for p in players.values():
        nid = p.get("nhl")
        team = p.get("nt") or p.get("t")
        if not nid or team not in tg:
            continue
        goalie = p["kind"] == "G"
        P = AV_G if goalie else AV_SK
        pre = p.get("pre") or p["p26"]
        a0 = min(1.0, (pre[0] or 0) / NHL_GAMES)
        hw = hurt.get(p["id"], set())
        dw = set() if goalie else dtd.get(p["id"], set())
        num = den = num2 = den2 = 0.0
        played_any = False
        age = 0.0                                    # weeks' worth of his team's games since the week looked at
        for w in reversed(order):
            row = gp[w].get(str(nid))
            g = row[0] if row else 0
            tt = week_team(w, nid, row, team)
            t_games = tg[tt].get(w, 0)
            wt = P["lam"] ** age
            age += 1 if not AV_PART else t_games / plan[tt][w] if plan[tt].get(w) else 0
            if not t_games:
                continue
            if w in hw and g < t_games:
                continue
            played_any = played_any or g > 0
            if not (w in dw and g < t_games):
                num2 += wt * min(g, t_games)
                den2 += wt * t_games
            num += wt * min(g, t_games)
            den += wt * t_games
        k = P["k"]
        if a0 == 0 and not played_any:
            continue
        out_long[nid] = round((k * a0 + num2) / (k + den2), 3) if k + den2 else a0
        # games already lost to injury listings this season (any week he was listed IR/OUT and missed games): his
        # long-run share of the team's games that week less the games he played (the dynasty model, E.futureWar)
        lost = 0.0
        for w in sorted(gp):
            if w not in hw:
                continue
            row = gp[w].get(str(nid))
            g = row[0] if row else 0
            tt = week_team(w, nid, row, team)
            t_games = tg[tt].get(w, 0)
            if t_games and g < t_games:
                lost += max(0.0, out_long[nid] * t_games - g)
        if lost > 0:
            out_inj[nid] = lost
        if P["lineup"] and team in depth_ok and not (p.get("inj") and _inj_out(p["inj"][0])):
            num += P["lineup"] if (p.get("dep") or {}).get("ln") else 0
            den += P["lineup"]
        out[nid] = round((k * a0 + num) / (k + den), 3) if k + den else a0
        n_ev += 1
        n_zero += not played_any
    log(f"Availability: {n_ev} players from weekly games ({len(order)} weeks, {len(stored)} stored), {n_zero} with no NHL games yet; "
        f"{sum(len(v) for v in hurt.values())} injured player-weeks left out "
        f"(+{sum(len(v) for v in dtd.values())} day-to-day weeks for the long run); lineups from {len(depth_ok)} depth charts")
    return out, out_long, out_inj


def ice_line(rows):
    """Least squares line rate = b0 + b1 x ice time per game + b2 x power-play ice time per game, weighted by games.
    rows = [(rate, minutes, PP minutes, games)]; None with too few rows (a week into the season)."""
    if len(rows) < 30:
        return None
    a = [[0.0] * 4 for _ in range(3)]
    for y, t, pp, g in rows:
        x = (1.0, t, pp)
        for i in range(3):
            for j in range(3):
                a[i][j] += g * x[i] * x[j]
            a[i][3] += g * x[i] * y
    for i in range(3):       # Gauss-Jordan
        m = max(range(i, 3), key=lambda r: abs(a[r][i]))
        if abs(a[m][i]) < 1e-9:
            return None
        a[i], a[m] = a[m], a[i]
        a[i] = [v / a[i][i] for v in a[i]]
        for r in range(3):
            if r != i:
                a[r] = [v - a[r][i] * w for v, w in zip(a[r], a[i])]
    return [a[i][3] for i in range(3)]


SOG_ATT = {"on": False}   # did tonight's build use the attempts (league.ros.sogAtt)


def on_net_share(sk):
    """Shots per attempt by position over every skater so far, {is defenseman: share}, or (None, why) when the NHL's
    attempts aren't there: missing for the skaters who shot, or fewer than their shots."""
    shot = [h for h in sk.values() if h["sog"]]
    if not shot:
        return None, "no shots yet"
    have = sum(1 for h in shot if (h.get("att") or 0) >= h["sog"])
    if have < 0.95 * len(shot):
        return None, f"the NHL's report has them for {have} of {len(shot)} skaters"
    out = {}
    for d in (True, False):
        rows = [h for h in shot if (h.get("pos") == "D") == d and h.get("att")]
        s_, a_ = sum(h["sog"] for h in rows), sum(h["att"] for h in rows)
        if not a_ or not 0.3 < s_ / a_ < 0.8:   # (about .53 for forwards, .43 for defensemen)
            return None, "the share on net can't be right"
        out[d] = s_ / a_
    return out, None


def shots_evidence(sog, att, share):
    """ROS_SOG_ATT: a skater's shots so far as the projection counts them (his real ones when his attempts are missing)"""
    m, k = ROS_SOG_ATT
    return m * sog + (1 - m) * att * (sog + k * share) / (att + k) if att >= sog else sog


def season_to_date(players, sk_hist, cor_est, sched, season_start, avail=None, avail_long=None, avail_inj=None):
    """2026-27 NHL stats so far -> p['ytd'] (Fantrax category order) and a rest-of-season projection that replaces
    p['p26'] (the preseason projection is kept in p['pre']). Nothing changes before the first game."""
    today = league_today()
    if ROS_SEASON == SEASON_ID:
        # Through yesterday, from the NHL's per-game totals: the same reports and end date as recent_form(), so the
        # season line always holds the 14-day one. The NHL's season report can trail them by a game for hours after a
        # late game (2026-12-12: 42 skaters a game behind at 06:40 UTC; equal games -> every stat equal).
        end = (today - dt.timedelta(days=1)).isoformat()
        sk, gk = (({}, {}) if end < season_start.isoformat() else
                  SB.range_stats(f"{ROS_SEASON // 10000}-09-01", end, max_age_days=0.5))
        if sk:   # Cor counted from play-by-play when every game day so far is (tools/pbp_cor.py), else the model
            log(f"Season to date: Cor {SB.count_cor(sk, season_start.isoformat(), end, today)}")
    else:   # test mode with an old season: its season reports
        reps = {rep: {r["playerId"]: r for r in API.stats_report("skater", rep, ROS_SEASON)} for rep in SB.SK_REPORTS}
        sk = skater_rows(reps["summary"], reps["realtime"], reps["summaryshooting"], reps["timeonice"])
        gk = goalie_rows(API.stats_report("goalie", "summary", ROS_SEASON))
    if not any(h["gp"] for h in sk.values()):
        log("Season to date: no games yet, projections are preseason")
        return 0
    tday = (today - season_start).days
    played = {t: sum(1 for r in rows if r[0] < tday) for t, rows in sched.items()}
    # stats with tonight's game in them while the date still counts it as to play (old season reports only: the
    # date-range totals carry no team and end yesterday): a team has played at least as many games as its busiest
    # skater (one team this season; traded players skipped)
    for h in sk.values():
        t = h.get("team") or ""
        if t and "," not in t and t in played:
            played[t] = max(played[t], h["gp"])
    if ROS_SEASON != SEASON_ID:  # test mode: pretend the whole old season has been played
        played = {t: 82 for t in sched}
    cats = ["PtD", "G", "A", "PIM", "SOG", "STP", "Hit", "Blk", "Tk", "Cor"]
    pos_rate = {}
    for grp in ("F", "D"):  # prior for call-ups with no preseason projection: 70% of an average projected regular
        rows = [p for p in players.values() if p["kind"] == "S" and p["pos"] == grp and p["p26"][0] >= 40]
        pos_rate[grp] = [0.7 * sum(p["p26"][c] / p["p26"][0] for p in rows) / max(1, len(rows)) for c in range(1, 11)]
    # normal shooting % (see ROS_G_MIX): last season's league rate by position, then each player's last three seasons
    last_s = ROS_SEASON - 10001
    lg_sh = {}
    for d in (True, False):
        rows = [r[last_s] for r in sk_hist.values() if last_s in r and (r[last_s].get("pos") == "D") == d]
        g_, s_ = sum(r["g"] for r in rows), sum(r["sog"] for r in rows)
        lg_sh[d] = g_ / s_ if s_ else (0.045 if d else 0.11)

    # Takeaways this season vs 2025-26, the level the preseason Tk projection is on (0.87 by December 2026: the league
    # records fewer again). Pulled toward 1 with TK_ENV_K skater-games (about two nights). Tested 2026-12-12 on the same
    # three splits as ROS_K (target: Tk per game from the cutoff to Dec 11): the era scaling in project_tk_cor alone cut
    # Tk error 3-9%, adding this level 4-14% (the bigger gain at the earlier cutoffs), with projected/actual Tk going from
    # 1.23/1.19/1.14 to 1.08/1.04/1.01. The same adjustment for the other categories made no difference or hurt
    # (PIM and STP run high early in a season and settle), so it is Tk only.
    last_rows = [r[last_s] for r in sk_hist.values() if last_s in r]
    ref_gp = sum(r["gp"] for r in last_rows)
    ref_tk = sum(r["tk"] for r in last_rows) / ref_gp if ref_gp else 0
    cur_gp, cur_tk = sum(h["gp"] for h in sk.values()), sum(h["tk"] for h in sk.values())
    tk_env = ((cur_tk + TK_ENV_K * ref_tk) / (cur_gp + TK_ENV_K) / ref_tk) if ref_tk else 1.0
    TK_LEVEL["env"] = round(tk_env, 4)
    TK_LEVEL[ROS_SEASON] = round(cur_tk / cur_gp, 4) if cur_gp else 0

    def norm_sh(nid, is_d):
        rows = [r for s_, r in (sk_hist.get(nid) or {}).items() if ROS_SEASON - 30003 <= s_ < ROS_SEASON]
        return (sum(r["g"] for r in rows) + lg_sh[is_d] * SH_PRIOR) / (sum(r["sog"] for r in rows) + SH_PRIOR)

    def k_share(nid):   # ROS_K_NEW: the share of k his preseason number gets
        gp3 = sum(r["gp"] for s_, r in (sk_hist.get(nid) or {}).items() if ROS_SEASON - 30003 <= s_ < ROS_SEASON)
        return min(1.0, ROS_K_NEW[0] + (1 - ROS_K_NEW[0]) * gp3 / ROS_K_NEW[1])

    on_net, why = on_net_share(sk) if ROS_SOG_ATT else (None, "off")   # ROS_SOG_ATT
    SOG_ATT["on"] = bool(on_net)

    # PROJ_LEVEL: what projected skaters have done so far against their preseason rates over the same games
    lvl_c = {c: cats.index(c) for c in PROJ_LEVEL}
    lvl_num, lvl_den, lvl_gp = {c: 0.0 for c in PROJ_LEVEL}, {c: 0.0 for c in PROJ_LEVEL}, 0
    for p in players.values():
        h = sk.get(p.get("nhl")) if p["kind"] == "S" and p.get("nhl") else None
        if not h or not h["gp"] or not p["p26"][0]:
            continue
        lvl_gp += h["gp"]
        for c, i in lvl_c.items():
            lvl_num[c] += h[c.lower()]
            lvl_den[c] += p["p26"][i + 1] / p["p26"][0] * h["gp"]
    proj_lvl = {}
    for c in PROJ_LEVEL:
        avg = lvl_den[c] / lvl_gp if lvl_gp else 0
        proj_lvl[c] = (lvl_num[c] + PROJ_LEVEL_K * avg) / (lvl_den[c] + PROJ_LEVEL_K * avg) if avg else 1.0
    TK_LEVEL["proj"] = {c: round(v, 4) for c, v in proj_lvl.items()}
    lvl_mult = [1.0] * 10
    for c, i in lvl_c.items():
        lvl_mult[i] = proj_lvl[c]
    lvl_mult[8] = tk_env
    # goalies: goals per shot and per 60 so far against what their preseason SV% and GAA said (G_LEVEL_K)
    gs = {"ga": 0.0, "ga_sv": 0.0, "sa": 0.0, "ga_gaa": 0.0, "min": 0.0}
    for p in players.values():
        h = gk.get(p.get("nhl")) if p["kind"] != "S" and p.get("nhl") else None
        pre = p["p26"]
        if not h or not h["gp"] or not pre[0] or not h["sa"]:
            continue
        sv0 = pre[3] if pre[3] <= 1 else pre[3] / 1000
        gs["ga"] += h["ga"]; gs["sa"] += h["sa"]; gs["min"] += h["toi"]
        gs["ga_sv"] += (1 - sv0) * h["sa"]; gs["ga_gaa"] += pre[2] * h["toi"] / 60
    g_sv = g_gaa = 1.0
    if gs["sa"] and gs["min"]:
        a_s = G_LEVEL_K[0] * gs["ga_sv"] / gs["sa"]; a_g = G_LEVEL_K[1] / 60 * gs["ga_gaa"] / (gs["min"] / 60)
        g_sv = (gs["ga"] + a_s) / (gs["ga_sv"] + a_s)
        g_gaa = (gs["ga"] + a_g) / (gs["ga_gaa"] + a_g)
    TK_LEVEL["proj"]["GoalsPerShot"], TK_LEVEL["proj"]["GAA"] = round(g_sv, 4), round(g_gaa, 4)

    # games from here (INJ_CURVES): the games tonight's injury listing still costs, then the long-run share of the rest
    curves = {}
    if ROS_SEASON == SEASON_ID and os.path.exists(INJ_CURVES):
        curves = json.load(open(INJ_CURVES, encoding="utf-8")).get("curves") or {}
    n_mis = [0, 0.0]

    def ros_gp(p, nid, av, left):
        a = 0.0 if no_team(p) else min(1.0, (avail_long or {}).get(nid, av))
        g = _inj_group(p.get("inj")) if curves else None
        miss = min(left, _missed_in(curves[g], left)) if g in curves else 0
        if miss:
            p["mis"], p["al"] = round(miss, 1), round(a, 3)   # the engine's week-by-week games use both (E.games)
            n_mis[0] += 1
            n_mis[1] += miss
        # goalies: this season's games lost to injury (weeks on the list so far + what tonight's listing still costs),
        # so the dynasty model can tell an injury from a smaller role (E.futureWar)
        ig = (avail_inj or {}).get(nid, 0.0) + a * miss
        if p["kind"] == "G" and ig >= 0.05:
            p["ig"] = round(ig, 1)
        return a * max(0.0, left - miss)

    # the NHL lists no team for him (his NHL page was read: "nt" is there and empty): an unsigned free agent. No games
    # until he signs (Evander Kane, unsigned all season, kept his preseason 74 GP and led the dashboard's free agents in
    # December; HQ usability test, 2026-12-18). A signing gives him a team in the next build, and the usual projection
    # from there. This holds whether or not he has played this season and whatever team the preseason export gave him:
    # released players (Jonas Johansson, 4 GP for OTT, was still down for 7.8 more games, his TBL export team's) and
    # export teams (Safonov VAN, Tynan COL) had kept small projections (fourth data audit, 2026-12-18).
    def no_team(p):
        return "nt" in p and not p["nt"]

    n = 0
    ICE_GP = {}  # player -> ice time per game so far (all, power play) for the ROS_ICE pull
    rates = []   # (player, blended per-game rates in cats order, projected GP, GP so far) for the ROS_SHRINK pull below
    g_rates = []  # goalies: (player, [W per GP, GAA, SV%, SHO per GP], projected GP, GP so far) for ROS_SHRINK_G
    for p in players.values():
        nid = p.get("nhl")
        if not nid:
            continue
        team = p.get("nt") or p.get("t")
        tp = played.get(team) or max(played.values() or [0])
        left = max(0, NHL_GAMES - tp)
        pre = p["p26"][:]
        if p["kind"] == "S":
            h = sk.get(nid)
            if not h or not h["gp"]:
                av = 0.0 if no_team(p) else (avail or {}).get(nid)
                if av is not None and pre[0]:   # no NHL games yet: same rates, fewer games
                    p["pre"], p["av"] = pre, av
                    tg_ = round(ros_gp(p, nid, av, left), 1)   # stats from the rounded GP: per-game rates stay the preseason ones
                    p["p26"] = [tg_] + [round(pre[c] / pre[0] * tg_ * lvl_mult[c - 1], 2) for c in range(1, 11)]
                    rates.append((p, [pre[c] / pre[0] * lvl_mult[c - 1] for c in range(1, 11)], tg_, 0))
                continue
            ytd = [h["gp"], h["g"] + h["a"] if p["pos"] == "D" else 0, h["g"], h["a"], h["pim"], h["sog"], h["stp"],
                   h["hit"], h["blk"], h["tk"], round(cor_est(h), 1)]
            gp0 = pre[0]
            base = [pre[c] / gp0 for c in range(1, 11)] if gp0 else pos_rate["D" if p["pos"] == "D" else "F"]
            if p["pos"] != "D":
                base[0] = 0.0
            base = [b * m for b, m in zip(base, lvl_mult)]   # takeaway level, SOG and Blk projection level
            av = 0.0 if no_team(p) else (avail or {}).get(nid)
            if av is None:
                av = ((AVAIL_K * min(1.0, gp0 / NHL_GAMES) + h["gp"]) / (AVAIL_K + tp)) if tp else min(1.0, gp0 / NHL_GAMES)
            av = min(1.0, av)
            p["av"] = round(av, 3)
            tot_gp = h["gp"] + ros_gp(p, nid, av, left)
            new = [round(tot_gp, 1)]
            ev = ytd[1:]
            ev[1] = ROS_G_MIX * h["g"] + (1 - ROS_G_MIX) * h["sog"] * norm_sh(nid, p["pos"] == "D")
            if on_net:
                ev[4] = shots_evidence(h["sog"], h.get("att") or 0, on_net[p["pos"] == "D"])
            kf = k_share(nid)
            rr = [(ROS_K[cat] * kf * base[c] + ev[c]) / (ROS_K[cat] * kf + h["gp"]) for c, cat in enumerate(cats)]
            new += [round(r * tot_gp, 2) for r in rr]
            rates.append((p, rr, tot_gp, h["gp"]))
            ICE_GP[p["id"]] = (h["toi"] / h["gp"], h["pp"] / h["gp"])
            p["ytd"], p["pre"], p["p26"] = ytd, pre, new
            # ice time per game (minutes): this season all / power play, and last season's for the usage trend
            last = (sk_hist.get(nid) or {}).get(ROS_SEASON - 10001) or {}
            p["ice"] = [round(h["toi"] / h["gp"], 2), round(h["pp"] / h["gp"], 2)]
            if last.get("gp", 0) >= 10:
                p["ice"] += [round(last["toi"] / last["gp"], 2), round(last["pp"] / last["gp"], 2), last["gp"]]
        else:
            h = gk.get(nid)
            if not h or not h["gp"]:
                av = 0.0 if no_team(p) else (avail or {}).get(nid)
                if av is not None and pre[0]:
                    p["pre"], p["av"] = pre, av
                    tg_ = round(ros_gp(p, nid, av, left), 1)
                    sv0 = pre[3] if pre[3] <= 1 else pre[3] / 1000
                    p["p26"] = [tg_, round(pre[1] / pre[0] * tg_, 2), round(pre[2] * g_gaa, 3), round(1 - (1 - sv0) * g_sv, 4), round(pre[4] / pre[0] * tg_, 2)]
                    g_rates.append((p, [pre[1] / pre[0], pre[2] * g_gaa, 1 - (1 - sv0) * g_sv, pre[4] / pre[0]], tg_, 0))
                continue
            # (five digits, as the NHL sends them: the pages show two and three, and a number rounded twice is off by one now and then: 2.395 for
            # 2.39497 stood there as 2.40, the NHL says 2.39)
            ytd = [h["gp"], h["w"], round(h["gaa"] or 0, 5), round(h["sv"] or 0, 5), h["sho"]]
            gp0 = pre[0]
            b = [pre[1] / gp0, pre[2], pre[3] if pre[3] <= 1 else pre[3] / 1000, pre[4] / gp0] if gp0 else [0.4, 3.1, 0.895, 0.05]
            b[1], b[2] = b[1] * g_gaa, 1 - (1 - b[2]) * g_sv   # this season's goalie level (G_LEVEL_K)
            av = 0.0 if no_team(p) else (avail or {}).get(nid)
            if av is None:
                av = ((AVAIL_K * min(1.0, gp0 / NHL_GAMES) + h["gp"]) / (AVAIL_K + tp)) if tp else min(1.0, gp0 / NHL_GAMES)
            av = min(1.0, av)
            p["av"] = round(av, 3)
            tot_gp = h["gp"] + ros_gp(p, nid, av, left)
            g = h["gp"]
            w_r = (ROS_K_G["W"] * b[0] + h["w"]) / (ROS_K_G["W"] + g)
            gaa = (ROS_K_G["GAA"] * b[1] + g * (h["gaa"] or b[1])) / (ROS_K_G["GAA"] + g)
            sv = (ROS_K_G["SV"] * b[2] + g * (h["sv"] or b[2])) / (ROS_K_G["SV"] + g)
            sho = (ROS_K_G["SHO"] * b[3] + h["sho"]) / (ROS_K_G["SHO"] + g)
            p["ytd"], p["pre"] = ytd, pre
            p["sa"] = h["sa"] or 0   # real shots against this season (the Buy Low / Sell High page; was GAA x GP / (1 - SV%), up to 34% high)
            p["p26"] = [round(tot_gp, 1), round(w_r * tot_gp, 2), round(gaa, 3), round(sv, 4), round(sho * tot_gp, 2)]
            g_rates.append((p, [w_r, gaa, sv, sho], tot_gp, g))
        n += 1
    # pull each blended rate toward its category's average (ROS_SHRINK); Pt-D only exists for defensemen
    for c, cat in enumerate(cats):
        sh = ROS_SHRINK.get(cat, 1.0)
        pool = [x for x in rates if cat != "PtD" or x[0]["pos"] == "D"]
        wsum = sum(g for _, _, _, g in pool)
        if (sh == 1.0 and cat not in ROS_ICE) or not wsum:
            continue
        mu = sum(r[c] * g for _, r, _, g in pool) / wsum
        SHRINK_MU[cat] = round(mu, 4)
        lines, si = {}, ROS_ICE.get(cat)
        if si is not None:     # toward players at his position with his ice time (ROS_ICE)
            for d in (True, False):
                lines[d] = ice_line([(r[c], *ICE_GP[p["id"]], g) for p, r, _, g in pool
                                     if (p["pos"] == "D") == d and g >= ROS_ICE_MIN and p["id"] in ICE_GP])
        for p, r, tgp, g in pool:
            v = mu + sh * (r[c] - mu)
            b = lines.get(p["pos"] == "D") if g and p["id"] in ICE_GP else None
            if b:     # few games: mostly the plain pull
                w, m = g / (g + ROS_ICE_MIN), b[0] + b[1] * ICE_GP[p["id"]][0] + b[2] * ICE_GP[p["id"]][1]
                v = max(0.0, w * (m + si * (r[c] - m)) + (1 - w) * v)
            p["p26"][c + 1] = round(v * tgp, 2)
    gw = sum(g for _, _, _, g in g_rates)
    for c, (cat, total, nd) in enumerate((("W", True, 2), ("GAA", False, 3), ("SV", False, 4), ("SHO", True, 2))):
        sh = ROS_SHRINK_G.get(cat, 1.0)
        if sh == 1.0 or not gw:
            continue
        mu = sum(r[c] * g for _, r, _, g in g_rates) / gw
        SHRINK_MU[cat] = round(mu, 4)
        for p, r, tgp, _ in g_rates:
            v = mu + sh * (r[c] - mu)
            p["p26"][c + 1] = round(v * tgp, nd) if total else round(v, nd)
    lvl_txt = ", ".join("%s x%.3f" % (c, v) for c, v in proj_lvl.items())   # (no nested quotes in f-strings: CI runs Python 3.11)
    sog_txt = (f"{ROS_SOG_ATT[0]} x shots + {1 - ROS_SOG_ATT[0]:.1f} x attempts x share on net (F {on_net[False]:.3f} D {on_net[True]:.3f})" if on_net else "shots only")
    if ROS_SOG_ATT and not on_net:
        log(f"  ! Shot attempts not used tonight ({why}): shots are projected from shots alone, as before")
    log(f"Season to date ({ROS_SEASON}): {n} players with games; rest-of-season projections blended (k = {ROS_K}, less with little NHL history {ROS_K_NEW}, goalies {ROS_K_G}; shots evidence {sog_txt}; goals evidence {ROS_G_MIX} x goals + {1 - ROS_G_MIX:.1f} x shots x normal SH%, league SH% F {lg_sh[False]:.3f} D {lg_sh[True]:.3f}; takeaway level x{tk_env:.3f} vs {last_s}; preseason {lvl_txt}, goalies goals/shot x{g_sv:.3f} GAA x{g_gaa:.3f}; rates pulled toward the category averages by {ROS_SHRINK}, toward players with the same ice time by {ROS_ICE}, goalies {ROS_SHRINK_G})")
    log(f"  rest-of-season games: {n_mis[0]} injured players expected to miss {n_mis[1]:.0f} more games in all ("
        f"{'curves from ' + os.path.relpath(INJ_CURVES, ROOT) if curves else 'no injury curves'})")
    return n


# Opponent factors for the weekly projections (tested 2026-12-12 on every 2025-26 and 2026-27 NHL game: a team's
# per-game total predicted from its own rate times its opponent's factor, with factors from earlier games only).
# "against": what a team's opponents record against it per game, as a share of the league average (shots, hits,
# blocks, goals): the multiplier for a skater facing that team. "for": what the team itself records (shots, goals):
# the multiplier for a goalie facing it. Each factor is this season's games blended with K games' worth of last
# season's factor, itself pulled toward 1 (W = weight kept). Takeaways and PIM showed no opponent effect, and since
# the NHL's 2024-25 tracking change the old arena (scorer) effects on hits and takeaways are mostly gone, so there is
# no rink term. Cut in deviance vs no opponent term: SOG 5.3%, Hit 5.0%, Blk 4.3%, G 1.0%; goalie side SA 7.1%, GA 1.2%.
# W (2026-12-12): a goalie's wins with the opponent's "against" wins factor (the share of games teams win against it,
# over .5). tools/research/opp_wins.py: second-half Brier score on NHL games 1.4-4.3% lower in each of 2022-23 to
# this season at K 20, W 0.5; on this season's 70 matchups (factors as of each lock) the wins category's log loss
# 0.649 -> 0.639, the matchups' overall unchanged (0.5501 -> 0.5504). docs/BUILD_NOTES.md "Goalie wins against the opponent".
OPP_FACTORS = {"SOG": ("against", "shots", 20, 0.8), "Hit": ("against", "hits", 15, 0.5),
               "Blk": ("against", "blockedShots", 20, 0.5), "G": ("against", "goals", 60, 1.0),
               "SF": ("for", "shots", 15, 0.5), "GF": ("for", "goals", 45, 0.5), "W": ("against", "wins", 20, 0.5)}


def opponent_factors(season=SEASON_ID):
    def games(sid):
        rt, sm = API.team_games(sid, "realtime"), API.team_games(sid, "summary")
        gf = {(r["gameId"], r["teamId"]): r.get("goalsFor") for r in sm}
        wn = {(r["gameId"], r["teamId"]): r.get("wins") or 0 for r in sm}
        by = defaultdict(list)
        for r in rt:
            by[r["gameId"]].append(r)
        out = []
        for gid, two in by.items():
            if len(two) != 2 or any(gf.get((gid, r["teamId"])) is None for r in two):
                continue
            a, b = two
            row = []
            for x, y in ((a, b), (b, a)):   # x's team = y's opponent abbrev
                row.append({"team": y["opponentTeamAbbrev"], "shots": x["shots"], "hits": x["hits"],
                            "blockedShots": x["blockedShots"], "goals": gf[(gid, x["teamId"])],
                            "wins": wn.get((gid, x["teamId"]), 0)})
            out.append(row)
        return out

    def raw(gl):
        n, f, a, tot = Counter(), defaultdict(Counter), defaultdict(Counter), Counter()
        for x, y in gl:
            for me, them in ((x, y), (y, x)):
                n[me["team"]] += 1
                for k in ("shots", "hits", "blockedShots", "goals", "wins"):
                    f[me["team"]][k] += me[k]; a[me["team"]][k] += them[k]; tot[k] += me[k]
        lg = {k: tot[k] / max(1, sum(n.values())) for k in tot}
        return n, f, a, lg

    try:
        cur = games(season)
        prev = games(season - 10001)
    except Exception as e:
        log(f"  ! opponent factors: NHL per-game team reports failed ({e}); weekly projections use no opponent term")
        return None
    if not cur and not prev:
        return None
    pn, pf, pa, plg = raw(prev)
    n, f, a, lg = raw(cur)
    teams = sorted(set(n) | set(pn))
    out = {}
    for t in teams:
        o = {}
        for k, (side, stat, K, W) in OPP_FACTORS.items():
            src, psrc = (a, pa) if side == "against" else (f, pf)
            last = psrc[t][stat] / pn[t] / plg[stat] if pn[t] and plg.get(stat) else 1.0
            prior = 1 + W * (last - 1)
            ratio = src[t][stat] / lg[stat] if n[t] and lg.get(stat) else 0.0
            o[k] = round((ratio + K * prior) / (n[t] + K), 4)
        o["n"] = n[t]
        out[t] = o
    spread = {k: round(float(sum((out[t][k] - 1) ** 2 for t in out) / len(out)) ** 0.5, 3) for k in OPP_FACTORS}
    log(f"Opponent factors: {len(cur)} games this season, {len(prev)} last; SD across teams {spread}")
    return {"t": out, "games": len(cur), "prevGames": len(prev),
            "k": {k: [v[2], v[3]] for k, v in OPP_FACTORS.items()},
            "note": "per-game factor vs league average: against = what opponents record vs the team, for = what it records"}


def recent_form(players, cor_est, days=14):
    """Each player's NHL games over the last `days` days through yesterday -> p['l14'] (skaters in the ytd order,
    goalies [GP, W, GAA, SV%, SHO, GA, SA]), for Hot & Cold. Same NHL reports and parsers as the live scoreboard."""
    today = league_today()
    end = today - dt.timedelta(days=1)
    start = end - dt.timedelta(days=days - 1)
    try:
        sk, gk = SB.range_stats(start.isoformat(), end.isoformat(), max_age_days=0.5)
        SB.count_cor(sk, start.isoformat(), end.isoformat(), today)
    except Exception as e:  # an incomplete NHL report: leave recent form out rather than publish part of it
        log(f"  ! recent form ({start}..{end}) not built: {e}")
        return None
    n = 0
    for p in players.values():
        nid = p.get("nhl")
        if not nid:
            continue
        if p["kind"] == "S":
            h = sk.get(nid)
            if not h or not h["gp"]:
                continue
            p["l14"] = [h["gp"], h["g"] + h["a"] if p["pos"] == "D" else 0, h["g"], h["a"], h["pim"], h["sog"], h["stp"],
                        h["hit"], h["blk"], h["tk"], round(cor_est(h), 1)]
            p["i14"] = [round(h["toi"] / h["gp"], 2), round(h["pp"] / h["gp"], 2)]   # ice time per game, minutes
        else:
            h = gk.get(nid)
            if not h or not h["gp"]:
                continue
            p["l14"] = [h["gp"], h["w"], round(h["gaa"] or 0, 5), round(h["sv"] or 0, 5), h["sho"], h["ga"], h["sa"]]   # (five digits: see p["ytd"])
        n += 1
    log(f"Recent form {start}..{end}: {n} players with games")
    return {"from": start.isoformat(), "to": end.isoformat(), "days": days, "n": n} if n else None


def attach_locks(weeks, snap):
    """Lineup-lock time of each week = the start of its Fantrax period (first puck drop). Needed before anything
    asks which week is being played."""
    if not snap:
        return
    lock = {p["n"]: re.sub(r"\.0(?=[-+])", "", p["start"]) for p in snap.get("periods", [])}
    lock = {n: v[:-2] + ":" + v[-2:] if re.search(r"[-+]\d{4}$", v) else v for n, v in lock.items()}
    for w in weeks:
        if w["n"] in lock:
            w["lock"] = lock[w["n"]]


def weekly_results(players, weeks, snap, beta_cor):
    """The live scoreboard for the week in progress and the category totals of every finished week."""
    attach_locks(weeks, snap)
    by_fid = {p["id"].strip("*"): (p["id"], p.get("nhl"), p["kind"] == "G", p["pos"] == "D") for p in players.values()}
    teams = (snap or {}).get("teams") or {}
    raw_dir = os.path.join(RAW, "weekly")
    try:
        score = SB.scoreboard(weeks, by_fid.get, beta_cor, teams, snap, log=log)
    except Exception as e:
        log(f"  ! Scoreboard failed: {e}")
        score = None
    try:
        SB.add_bench(weeks, by_fid.get, beta_cor, teams, raw_dir=raw_dir, log=log)
    except Exception as e:
        log(f"  ! Bench lines for saved weeks failed: {e}")
    try:
        hist = SB.history(weeks, by_fid.get, beta_cor, teams, snap, raw_dir=raw_dir, log=log)
    except Exception as e:
        log(f"  ! Weekly history failed: {e}")
        hist = []
    # player lines of each finished week, loaded by the Scoreboard page on demand (data/weeks/wNN.js)
    wk_dir = os.path.join(OUT, "weeks")
    # first those of the season before go: its week 1 would be shown as this one's, and the data gate would take the new, still
    # short one for a broken file and publish nothing in the opening week
    begun = {w["n"] for w in weeks if dt.datetime.fromisoformat(w.get("lock") or w["start"] + "T23:59:00+00:00") <= SB.now_utc()}
    for fn in os.listdir(wk_dir) if os.path.isdir(wk_dir) else []:
        m = re.fullmatch(r"[wd](\d+)\.js", fn)
        if m and (not last_build()["same"] or int(m.group(1)) not in begun):
            os.remove(os.path.join(wk_dir, fn))
    for h in hist:
        src = os.path.join(raw_dir, f"week_{h['n']:02d}.json")
        if os.path.exists(src):
            with open(src, encoding="utf-8") as f:
                rec = json.load(f)
            os.makedirs(wk_dir, exist_ok=True)
            body = json.dumps({"n": rec["n"], "teams": {c: dict({"pl": t["pl"], "active": t["active"]}, **({"bench": t["bench"], "minors": t["minors"]} if "bench" in t else {})) for c, t in rec["teams"].items()}}, separators=(",", ":"), sort_keys=True)
            with open(os.path.join(wk_dir, f"w{h['n']:02d}.js"), "w", encoding="utf-8") as f:
                f.write(f"/* generated by tools/build_data.py - do not edit */\nwindow.DP=window.DP||{{}};DP.weekDetail=DP.weekDetail||{{}};DP.weekDetail[{rec['n']}]={body};\n")
    # each day of each week played, for the day-by-day flow of every matchup (data/weeks/dNN.js, loaded on demand).
    # The week in progress and the one before are refreshed every night; older weeks are read from their saved file
    # (and computed once if it is missing, or was saved before Cor was counted from play-by-play: no "cor" field, or
    # before goalie saves were kept: no "svx" field, which adds them with one goalie report a day).
    cur = SB.current_week(weeks, SB.now_utc())
    for w in weeks:
        if not cur or not w.get("lock") or w["n"] > cur["n"]:
            continue
        saved = os.path.join(raw_dir, f"days_{w['n']:02d}.json")
        try:
            rec = None
            if os.path.exists(saved) and w["n"] < cur["n"] - 1:
                with open(saved, encoding="utf-8") as f:
                    rec = json.load(f)
            if not (rec and rec.get("cor") and rec.get("svx")):   # (svx: goalie saves added once, scoreboard.py)
                rec = SB.week_days(w, by_fid.get, beta_cor, teams, snap, raw_dir=raw_dir, log=log)
        except Exception as e:
            log(f"  ! Day-by-day totals for week {w['n']} failed: {e}")
            rec = None
        if rec and rec.get("days"):
            os.makedirs(wk_dir, exist_ok=True)
            body = json.dumps({"n": rec["n"], "days": [{"d": d, "teams": t} for d, t in sorted(rec["days"].items())]}, separators=(",", ":"), sort_keys=True)
            with open(os.path.join(wk_dir, f"d{w['n']:02d}.js"), "w", encoding="utf-8") as f:
                f.write(f"/* generated by tools/build_data.py - do not edit */\nwindow.DP=window.DP||{{}};DP.weekDays=DP.weekDays||{{}};DP.weekDays[{rec['n']}]={body};\n")
    started = any(w.get("lock") and dt.datetime.fromisoformat(w["lock"]) <= SB.now_utc() for w in weeks)
    if started and not (score and score.get("teams")):
        log("  !! The season has started but the scoreboard is EMPTY. The Live Scoreboard page will have nothing to show.")
    return score, hist


# ----------------------------------------------------------------------------- NHLe
NHLE = {
    # Standard NHL-equivalency factors (points in league x factor = NHL points). Core values from the rebuild plan
    # (AHL .389 ... J20 .05); the rest are approximate values from public NHLe studies and are labelled as such.
    "NHL": 1.0, "AHL": 0.389, "KHL": 0.77, "SHL": 0.57, "Liiga": 0.44, "NL": 0.46, "DEL": 0.38,
    "Czechia": 0.43, "Czech": 0.43, "ELH": 0.43, "Slovakia": 0.26, "NCAA": 0.19, "OHL": 0.14, "WHL": 0.14,
    "QMJHL": 0.11, "USHL": 0.09, "J20 Nationell": 0.05, "J20": 0.05, "U20 SM-sarja": 0.05, "Allsvenskan": 0.31,
    "HockeyAllsvenskan": 0.31, "Mestis": 0.19, "VHL": 0.26, "MHL": 0.07, "NTDP": 0.08, "USDP": 0.08, "USNTDP": 0.08,
    "BCHL": 0.05, "AJHL": 0.04, "ECHL": 0.12, "ICEHL": 0.21, "EBEL": 0.21, "Norway": 0.19, "Denmark": 0.16,
    "SL": 0.21, "U18 SM-sarja": 0.03, "J18 Region": 0.02, "Extraliga": 0.43, "J20 SuperElit": 0.05,
    "NAHL": 0.03, "OJHL": 0.03, "H-East": 0.19, "WCHA": 0.19, "U20 SM-liiga": 0.05, "Swe-Jr.": 0.05,
}
NHLE_ALIASES = {
    "SM-liiga": "Liiga", "SM-l": "Liiga", "Liiga": "Liiga", "Czech2": "Slovakia", "Czech Extraliga": "Czechia",
    "Czechia": "Czechia", "CZE": "Czechia", "Swiss": "NL", "NLA": "NL", "Swiss-A": "NL", "National League": "NL",
    "SuperElit": "J20", "J20 SuperElit": "J20", "U20-SM-liiga": "U20 SM-sarja", "Jr. A SM-liiga": "U20 SM-sarja",
    "U20 SM-liiga": "U20 SM-sarja", "USNTDP Juniors": "NTDP", "U.S. National Development Team": "NTDP",
    "USDP": "NTDP", "USHS-Prep": None, "HS-MN": None, "Russia": "KHL", "Russia2": "VHL", "Russia-Jr.": "MHL",
    "Deutschland": "DEL", "GER": "DEL", "DEL2": None, "Sweden": "SHL", "Sweden-2": "Allsvenskan",
    "Sweden-Jr.": "J20", "Finland": "Liiga", "Finland-2": "Mestis", "Finland-Jr.": "U20 SM-sarja",
    # older player pages name the NCAA conference or use other codes (found by tools/research/nhle_backtest.js)
    "CCHA": "NCAA", "ECAC": "NCAA", "NCHC": "NCAA", "Big Ten": "NCAA", "Hockey East": "NCAA", "Rus-KHL": "KHL",
    "CzRep": "Czechia", "Fin-Jr.": "U20 SM-sarja", "Germany": "DEL", "Russia-2": "VHL", "H-East": "NCAA", "WCHA": "NCAA",
    # Sweden's junior series took new names in 2025-26 (the engine maps them too: E.NHLE_RENAMED)
    "U20 Nationell": "J20 Nationell", "U18 Region": "J18 Region",
}


def nhle_factor(lg):
    if not lg:
        return None
    if lg in NHLE:
        return NHLE[lg]
    a = NHLE_ALIASES.get(lg)
    if a:
        return NHLE.get(a)
    for k, v in NHLE.items():
        if k.lower() == lg.lower():
            return v
    return None


# ----------------------------------------------------------------------------- depth charts & injuries (research)
# a listing whose latest news isn't about the absence (the words tools/research/scrape_dfo.py puts there)
NO_INJ_NEWS = "Listed on Daily Faceoff's injury list; latest news isn't about the absence."
OLD_NEWS_GP = 2


def date_injuries(items, find, today):
    """Tonight's injury list (tools/research/injuries.json), changed in place, against the nightly lists before it
    (raw/<season>/avail/injury_days.json) and the game logs. Two things a listing got wrong (number audit, 2026-12-23):
    - old news as the reason: the newest blurb on the page can be about an earlier absence (Elias Salomonsson, listed
      day-to-day on December 22, read "personal" from November 21, 14 games before). When a player has played
      OLD_NEWS_GP or more NHL games between the blurb and the night he came on the list, the reason and the return in it
      go. Played back over this season's lists that is 8 listings, with 4 to 18 games in between.
    - a listing with no news of its own was dated by the page's last update, a new date every few nights. It now has the
      first night of his stay on the list."""
    ipath = os.path.join(AV_DIR, "injury_days.json")
    past = json.load(open(ipath, encoding="utf-8")) if os.path.exists(ipath) else {}
    nights = sorted((d for d in past if d < today), reverse=True)
    on = {d: {(x[1], x[0], x[3] if len(x) > 3 else "") for x in past[d]} for d in nights}
    played = {}

    def days_played(nid):
        if not played:
            played[""] = set()
            for fn in sorted(os.listdir(GL_DIR)) if os.path.isdir(GL_DIR) else []:
                x = json.load(open(os.path.join(GL_DIR, fn), encoding="utf-8"))
                for k in ("s", "g"):
                    for pid in x.get(k) or {}:
                        played.setdefault(pid, set()).add(fn[:10])
        return played.get(str(nid), set())

    n_old = 0
    for it in items:
        team, nm, ps, since = it.get("team", ""), it.get("name", ""), it.get("pos", ""), today
        for d in nights:
            if (team, nm, ps) not in on[d] and (team, nm, "") not in on[d]:
                break
            since = d
        if it.get("date") and it["date"] < since and (it.get("injury") or it.get("ret")):
            p = find(team, nm, ps or None)
            if p and p.get("nhl") and sum(it["date"] < d < since for d in days_played(p["nhl"])) >= OLD_NEWS_GP:
                it.update(injury="", ret="", detail=NO_INJ_NEWS, holdout=False)
                n_old += 1
        if it.get("detail") == NO_INJ_NEWS:
            it["date"] = since
    return n_old


def attach_depth(players):
    """Tag players with their Daily Faceoff line / PP unit / goalie slot and current injury status."""
    dpath, ipath = os.path.join(RESEARCH, "depth.json"), os.path.join(RESEARCH, "injuries.json")
    if not os.path.exists(dpath):
        return
    depth = json.load(open(dpath, encoding="utf-8"))
    inj = json.load(open(ipath, encoding="utf-8")) if os.path.exists(ipath) else {"items": []}
    find = dfo_matcher(players, depth)
    tagged = 0
    for team, d in depth.get("teams", {}).items():
        for key in ("f1", "f2", "f3", "f4", "d1", "d2", "d3", "pp1", "pp2", "pk1", "pk2", "goalies"):
            for i, nm in enumerate(d.get(key, [])):
                p = find(team, nm)
                if not p:
                    continue
                dep = p.setdefault("dep", {})
                if key.startswith("pp"):
                    dep["pp"] = int(key[2])
                elif key.startswith("pk"):
                    dep["pk"] = int(key[2])
                elif key == "goalies":
                    dep["g"] = i + 1
                else:
                    dep["ln"] = key.upper()
                tagged += 1
    n_inj, n_old = 0, date_injuries(inj.get("items", []), find, league_today().isoformat())
    for it in inj.get("items", []):
        p = find(it["team"], it["name"], it.get("pos"))
        if p:
            p["inj"] = [it["status"], it.get("injury", ""), it.get("ret", ""), it.get("date", ""), 1 if it.get("holdout") else 0]
            n_inj += 1
    log(f"Depth (Daily Faceoff, {depth.get('updated')}): {tagged} line/PP/goalie tags; injuries matched {n_inj}/{len(inj.get('items', []))}, {n_old} with old news")


# ----------------------------------------------------------------------------- league trades & draft picks
def split_trades(mvs):
    """One day's asset moves (each {"from", "to", ...}) -> trades. Teams joined by moves form one trade, except a hub:
    one team swapping with two or more others that send each other nothing, every swap going both ways. Fantrax's
    trade export has no trade id, and that is how separate trades processed the same night look (Jul 24, 2026 and
    Dec 18, 2025 differ in objection count, so they are known to be separate), so each swap is its own trade.
    A real three-team deal sends something between the other teams too, or has a one-way leg (Nov 12, 2026)."""
    parent = {}

    def find(x):
        parent.setdefault(x, x)
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x
    for mv in mvs:
        parent[find(mv["from"])] = find(mv["to"])
    groups = defaultdict(list)
    for mv in mvs:
        groups[find(mv["from"])].append(mv)
    out = []
    for g in groups.values():
        pairs = defaultdict(set)
        for mv in g:
            pairs[frozenset((mv["from"], mv["to"]))].add(mv["from"])
        if len(pairs) >= 2 and len(set.intersection(*[set(p) for p in pairs])) == 1 and all(len(d) == 2 for d in pairs.values()):
            out += [[mv for mv in g if frozenset((mv["from"], mv["to"])) == p] for p in pairs]
        else:
            out.append(g)
    return out


def join_halves(groups, days=2):
    """A trade whose two sides reached Fantrax's rosters on different nights -> one trade again. groups: [(day, moves)], as
    split_trades makes them for each day; returns lists of those pairs, one list per trade, its earliest part first.
    A part that goes one way only joins one seen within two days between the same teams: the other way's one-way part,
    or, when it holds a pick or cap space (which only change hands in trades), whatever trade those teams made. A lone
    player going one way beside a finished trade stays on his own (a waiver claim)."""
    def at(x):
        t = max((e.get("seen") or "" for e in x[1]), default="") or x[0] + "T12:00:00+00:00"
        return dt.datetime.fromisoformat(t.replace("Z", "+00:00"))

    def legs(c):
        return {(e["from"], e["to"]) for x in c for e in x[1]}
    out = [[x] for x in sorted(groups, key=at)]
    for x in [c[0] for c in out]:
        mine = next(c for c in out if any(y is x for y in c))
        way = legs([x])
        if len(way) != 1 or len(legs(mine)) != 1:
            continue
        (a, b), sure = next(iter(way)), any(e["type"] in ("pick", "cap") for e in x[1])
        near = [(min(abs((at(y) - at(x)).total_seconds()) for y in c), i) for i, c in enumerate(out)
                if c is not mine and {a, b} <= {t for leg in legs(c) for t in leg} and (legs(c) == {(b, a)} or sure)]
        near = [n for n in near if n[0] <= days * 86400]
        if near:
            c = out[min(near)[1]]
            c += mine
            c.sort(key=at)
            out = [o for o in out if o is not mine]
    return sorted(out, key=lambda c: at(c[0]))


def trade_season(day):
    """The season a trade was made in, by its date: "2026-27", or "2026 offseason" from July to September."""
    y = int(day[:4])
    return f"{y} offseason" if "07-01" <= day[5:] < "10-01" else sy(y - _y0 - (day[5:] < "07-01"))


def load_trades(players):
    """Fantrax trade history -> trades (grouped) + current draft-pick ownership (replayed from pick trades)."""
    rows = []
    for fn, path in league_files(RAW).items():   # (a new season's folder needs no copy of the older files)
        if fn.startswith("trades") and fn.endswith(".csv"):
            with open(path, encoding="utf-8-sig") as f:
                rows += list(csv.DictReader(f))
    months = {m: i for i, m in enumerate(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], 1)}
    by_name = {}
    for p in players.values():
        by_name.setdefault(norm_name(p["n"]), []).append(p)
    seen, uniq = set(), []
    for r in rows:
        key = tuple(r.get(k, "") for k in ("Player", "From", "To", "Date (EDT)"))
        if key in seen:
            continue
        seen.add(key)
        uniq.append(r)
    moves = []
    for r in uniq:
        m = re.match(r"\w{3} (\w{3}) (\d+), (\d{4}), (\d+):(\d+)(AM|PM)", r["Date (EDT)"].strip())
        date = dt.date(int(m.group(3)), months[m.group(1)], int(m.group(2))).isoformat() if m else r["Date (EDT)"]
        frm, to = team_code(r["From"]), team_code(r["To"])
        if not frm or not to:
            log(f"  ! trade row with unknown team: {r}")
        mv = {"date": date, "from": frm, "to": to, "fromName": r["From"], "toName": r["To"],
              "obj": int(num(r.get("# Obj"))), "period": int(num(r.get("Period")))}
        name = r["Player"].strip()
        pk = re.match(r"(\d{4}) Draft Pick, Round (\d) \((.+)\)", name)
        cap = re.match(r"Salary Cap: \$([\d,]+)", name)
        if pk:
            mv.update({"kind": "pick", "year": int(pk.group(1)), "round": int(pk.group(2)), "orig": team_code(pk.group(3)),
                       "origName": pk.group(3), "label": f"{pk.group(1)} R{pk.group(2)} ({pk.group(3)})"})
        elif cap:
            mv.update({"kind": "cap", "amt": num(cap.group(1)) / 1e6, "label": name})
        else:
            pos = re.sub(r"<[^>]+>", "", r.get("Position", ""))
            mv.update({"kind": "player", "label": name, "nhlTeam": r.get("Team", ""), "pos": pos})
            cands = by_name.get(norm_name(name), [])
            if len(cands) > 1:
                cands = [c for c in cands if (c["pos"] == pos or (pos == "F" and c["pos"] not in ("D", "G")))] or cands
            if cands:
                mv["id"] = cands[0]["id"]
        moves.append(mv)
    # group into trades: same date, period and objection count (Fantrax counts objections per trade), then connected
    # teams, with a hub of two-way swaps split into its swaps (split_trades)
    trades = []
    by_date = defaultdict(list)
    for mv in moves:
        by_date[(mv["date"], mv["period"], mv["obj"])].append(mv)
    for key in sorted(by_date):
        date = key[0]
        for g in split_trades(by_date[key]):
            teams = sorted(set([m["from"] for m in g] + [m["to"] for m in g]))
            trades.append({"date": date, "period": g[0]["period"], "teams": teams, "moves": g,
                           "obj": max(m["obj"] for m in g),
                           "season": trade_season(date)})
    trades.sort(key=lambda t: t["date"], reverse=True)
    for i, t in enumerate(trades):
        t["id"] = len(trades) - i
    # replay pick ownership chronologically
    owner = {}
    for y in PICK_YEARS:
        for rd in range(1, PICK_ROUNDS + 1):
            for code, _ in GMS:
                owner[(y, rd, code)] = code
    issues = 0
    for mv in sorted([m for m in moves if m["kind"] == "pick"], key=lambda m: m["date"]):
        k = (mv["year"], mv["round"], mv["orig"])
        if k not in owner:
            log(f"  ! pick outside tracked years: {mv['label']}")
            continue
        if owner[k] != mv["from"]:
            issues += 1
            log(f"  ~ pick chain: {mv['label']} moved {mv['from']}->{mv['to']} on {mv['date']} but tracked owner was {owner[k]}")
        owner[k] = mv["to"]
    picks = [{"year": y, "round": rd, "orig": o, "owner": owner[(y, rd, o)]} for (y, rd, o) in sorted(owner)]
    moved = [p for p in picks if p["owner"] != p["orig"] and p["year"] > _y0]
    log(f"Trades: {len(trades)} trades ({len(moves)} rows); picks moved ({_y0 + 1}+): {len(moved)}; chain issues: {issues}")
    unmatched = sorted(set(m["label"] for m in moves if m["kind"] == "player" and "id" not in m))
    if unmatched:
        log(f"  ~ traded players not in the current player file: {unmatched}")
    return {"trades": trades, "picks": picks, "aliases": OLD_TEAM_NAMES,
            "pickYears": PICK_YEARS, "rounds": PICK_ROUNDS,
            "note": "Pick ownership replayed from the Fantrax trade history (each team starts with its own picks)."}


def graduates(players, slots, today):
    """The MNR players past the career-games line, for the graduation rule (gradNote in config/league.json): one on the
    active roster when he graduates, or promoted since, can't go back to the minors. {id: [the day of the game that
    graduated him, the slot he was in then, 1 if he has been up since, the day he was first seen back in the minors or None]}. The day comes from the
    game logs; a line crossed in games not logged yet (last night's) counts as today, one from before the season as None."""
    days = defaultdict(list)
    grads = {i: p for i, p in players.items() if p["gm"] and p["ct"] == "MNR" and p.get("cgp", 0) >= (GRAD_G if p["pos"] == "G" else GRAD_SK)}
    ids = {str(p["nhl"]): i for i, p in grads.items() if p.get("nhl")}
    for fn in sorted(os.listdir(GL_DIR)) if grads and os.path.isdir(GL_DIR) else []:
        if re.match(r"\d{4}-\d\d-\d\d\.json$", fn):
            x = json.load(open(os.path.join(GL_DIR, fn), encoding="utf-8"))
            for k in ("s", "g"):
                for nid in x.get(k) or {}:
                    if nid in ids:
                        days[ids[nid]].append(fn[:10])
    out = {}
    for i, p in grads.items():
        over, mine = p["cgp"] - (GRAD_G if p["pos"] == "G" else GRAD_SK), days[i]
        gp = max((p.get("ytd") or [0])[0] or 0, len(mine))   # (the logs can be a night behind his career total)
        k = gp - over - 1                                    # the index, among this season's games, of the one that did it
        day = None if k < 0 else mine[k] if k < len(mine) else today
        log = slots.get(i.strip("*")) or []
        then = [e for e in log if e[0][:10] <= day] if day else log[:1]
        was, up, down = (then[-1][2] if then else log[0][2] if log else p.get("fs")), False, None
        up = was in ("A", "R")
        for e in log:
            if day and e[0][:10] <= day:
                continue
            if e[2] in ("A", "R"):
                up = True
            elif e[2] == "M" and up and not down:
                down = e[0][:10]
        out[i] = [day, was, 1 if up else 0, down]
    return out


def cap_penalties(players, sheet, moves):
    """Cap hit penalties (dead cap): a dropped contract keeps deadCapPct of every remaining season.
    Sources, in order: (1) contract-sheet deals whose player is no longer on that team (and wasn't traded with the
    same contract), (2) drops seen in the nightly Fantrax log, (3) raw/<season>/league/cap_penalties.csv, which the
    commissioner can edit to match Fantrax's 'Cap hit penalties' (its rows replace the derived ones)."""
    pct = CFG.get("deadCapPct", 0.5)
    counts = set(CFG.get("deadCapContracts", ["BID", "ELC1", "RFA1"]))  # FA-contract drops cost nothing
    out = {}
    # who still has a deal that counts: a player his own team dropped and picked up again as a free agent doesn't
    on_team = {(norm_name(p["n"]), p["gm"]) for p in players.values() if p["gm"] and p["ct"] != "FA"}
    by_name = defaultdict(list)
    for p in players.values():
        if p["gm"]:
            by_name[norm_name(p["n"])].append(p)
    # deals that were traded this season, contract and all: whoever drops the player pays, not the team on the sheet
    dealt = defaultdict(list)
    for e in moves or []:
        if e.get("type") == "move" and e.get("sal"):
            p = players.get(f"*{e['id'].strip('*')}*")
            dealt[norm_name(p["n"] if p else e.get("n") or e["id"])].append(e)
    for r in sheet:
        gm = team_code(r["gm"]) if r["gm"] else None
        if not gm or r["ct"] not in counts:
            continue
        amt = [round(v * pct, 3) if isinstance(v, (int, float)) and v > 0 else 0 for v in r["yrs"]]
        key = norm_name(r["name"])
        for e in dealt.get(key, []):
            if e["from"] == gm and e["ct"] == r["ct"] and isinstance(r["yrs"][0], (int, float)) and abs(e["sal"] / 1e6 - r["yrs"][0]) < 0.001:
                gm = e["to"]
        # an older deal of a player who has signed a new one since (pick_row): the team that dropped it still pays, whoever
        # has him now, itself included
        if not any(amt) or ((key, gm) in on_team and not r.get("old")):
            continue
        cur = r["yrs"][0] if isinstance(r["yrs"][0], (int, float)) else None
        if not r.get("old") and any(q["ct"] == r["ct"] and cur is not None and abs(q["sal"] / 1e6 - cur) < 0.001 for q in by_name.get(key, [])):
            continue  # traded with his contract
        out[(gm, key)] = {"gm": gm, "n": r["name"], "amt": amt, "src": "contract sheet",
                          "note": f"{r['ct']} ${cur or 0:.2f}M, no longer on that roster"}
    for e in moves or []:
        if e.get("type") != "drop" or e.get("ct") not in counts or not e.get("sal"):
            continue
        d = dt.date.fromisoformat(e["d"])
        yi = (d.year if d.month >= 7 else d.year - 1) - _y0
        if yi < 0 or yi > 6:
            continue
        p = players.get(f"*{e['id']}*")
        if p and (norm_name(p["n"]), e["from"]) in on_team:
            continue  # the drop was undone: he's back with his contract
        yrs = (p.get("c") or {}).get("y") if p and p["ct"] == e["ct"] else None
        amt = [0.0] * 7
        for y in range(yi, 7):
            v = yrs[y] if yrs and y < len(yrs) else (e["sal"] / 1e6 if y == yi else None)
            if isinstance(v, (int, float)) and v > 0:
                amt[y] = round(v * pct, 3)
            elif y > yi:
                break
        name = p["n"] if p else e.get("n", e["id"])
        key = (e["from"], norm_name(name))
        if key not in out and any(amt):
            out[key] = {"gm": e["from"], "n": name, "amt": amt, "src": "Fantrax drop " + e["d"], "note": f"{e.get('ct')} ${e['sal'] / 1e6:.2f}M dropped"}
    path = league_files(RAW).get("cap_penalties.csv") or os.path.join(RAW, "league", "cap_penalties.csv")
    if os.path.exists(path):
        with open(path, encoding="utf-8-sig") as f:
            for r in csv.DictReader(f):
                if not (r.get("team") and r.get("player")):
                    continue
                gm = team_code(r["team"]) or r["team"].strip()
                amt = [round(num(r.get(y)), 3) for y in YEARS]
                key = (gm, norm_name(r["player"]))
                if any(amt):
                    out[key] = {"gm": gm, "n": r["player"].strip(), "amt": amt, "src": "commissioner", "note": (r.get("note") or "").strip()}
                else:
                    out.pop(key, None)
    else:  # first run: write the derived list so the commissioner has a file to correct
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8", newline="") as f:
            w = csv.writer(f)
            w.writerow(["team", "player"] + YEARS + ["note"])
            for v in sorted(out.values(), key=lambda v: (v["gm"], v["n"])):
                w.writerow([v["gm"], v["n"]] + [x or "" for x in v["amt"]] + [v["src"] + ": " + v["note"]])
    pen = sorted(out.values(), key=lambda v: (v["gm"], -v["amt"][0]))
    for v in pen:
        log(f"  $ cap penalty {v['gm']}: {v['n']} {[x for x in v['amt'] if x]} ({v['src']})")
    return pen


def add_logged_trades(league, moves, season=None):
    """Trades the nightly Fantrax log saw (players and picks switching teams the same night) that aren't in the uploaded
    trade exports yet. A one-way player move with nothing coming back is a waiver claim, not a trade.
    season: the label for a trade's day, for the log of a season that is over (trade_season); else this season's."""
    # what the uploaded trade exports already list: the same asset going between the same two teams within a few days
    # of the night the log saw it (an asset can be traded again later, so the asset alone isn't enough)
    known = defaultdict(list)
    for t in league["trades"]:
        for m in t["moves"]:
            what = round(m["amt"] * 1e6) if m["kind"] == "cap" else m.get("id") or f"pick-{m.get('year')}-{m.get('round')}-{m.get('orig')}"
            known[(what, m["from"], m["to"])].append(m["date"])

    def listed(e):
        what = e["amt"] if e["type"] == "cap" else e["id"]
        day = dt.date.fromisoformat(e["d"])
        return any(abs((day - dt.date.fromisoformat(d)).days) <= 4 for d in known.get((what, e["from"], e["to"]), []))
    by_day = defaultdict(list)
    for e in moves:
        if e["type"] in ("move", "pick", "cap") and e.get("from") and e.get("to") and not listed(e):
            by_day[e["d"]].append(e)
    added = 0
    for parts in join_halves([(day, g) for day, evs in by_day.items() for g in split_trades(evs)]):
        # (dated by its first part: the trade was made before any of it showed, and its address stays the same)
        day, first = parts[0]
        g = [e for _, part in parts for e in part]
        dirs = {(e["from"], e["to"]) for e in g}
        if not any((b, a) in dirs for a, b in dirs) and not any(e["type"] in ("pick", "cap") for e in g):
            continue  # one-way player move: waiver claim
        mv = []
        for e in g:
            if e["type"] == "cap":
                mv.append({"date": day, "from": e["from"], "to": e["to"], "kind": "cap", "amt": e["amt"] / 1e6,
                           "label": f"Cap space: ${e['amt']:,.0f}", "obj": 0, "period": 0})
            elif e["type"] == "pick":
                mv.append({"date": day, "from": e["from"], "to": e["to"], "kind": "pick", "year": e["year"], "round": e["round"],
                           "orig": e["orig"], "label": f"{e['year']} R{e['round']} ({e['orig']})", "obj": 0, "period": 0})
            else:
                mv.append({"date": day, "from": e["from"], "to": e["to"], "kind": "player", "id": e["id"], "label": e["n"],
                           "obj": 0, "period": 0})
        tr = {"date": day, "period": 0, "teams": sorted({e["from"] for e in g} | {e["to"] for e in g}),
              "moves": mv, "obj": 0, "season": season(day) if season else SEASON_LABEL, "src": "Fantrax nightly log (date seen)"}
        if all(e.get("prev") and e.get("seen") for e in first):  # made between the two snapshots (E.htdInfo)
            tr["prev"], tr["seen"] = min(e["prev"] for e in first), max(e["seen"] for e in first)
            if FX.gap_days(tr["prev"], tr["seen"]) > 1.5:  # seen after nights with no snapshot
                tr["src"] = "Fantrax nightly log (seen " + day + ", made some time after " + tr["prev"][:10] + ")"
        if len(parts) > 1:   # when the rest of it was seen (what's new since a visit)
            tr["rest"] = max(e.get("seen") or d + "T12:00:00+00:00" for d, part in parts[1:] for e in part)
            log(f"  trade between {' and '.join(tr['teams'])}: its parts were seen on {', '.join(d for d, _ in parts)}")
        league["trades"].append(tr)
        added += 1
    if added:
        league["trades"].sort(key=lambda t: t["date"], reverse=True)
        for i, t in enumerate(league["trades"]):
            t["id"] = len(league["trades"]) - i
        log(f"Trades: {added} {'new trade(s) picked up from the Fantrax nightly log' if not season else 'trade(s) from the nightly log of an earlier season'}")


def team_caps(snap, moves):
    """Traded cap space. Fantrax keeps a salary cap per team: the league cap, plus cap space the team took in
    trades, minus what it sent. Returns {team: $M above or below the league cap} for this season (teams at the league
    cap are left out). Next season every team is back at the league cap, so only the first year is filled."""
    caps = snap.get("caps") or {}
    if not caps:
        return {}
    base = FX.cap_base(caps)
    if abs(base - CAP) > 1:
        log(f"  ! Fantrax's league cap is ${base / 1e6:.2f}M but config/league.json says ${CAP / 1e6:.2f}M for {SEASON_LABEL}")
    adj = {t: round((v - base) / 1e6, 3) for t, v in caps.items() if v != base}
    logged = defaultdict(float)
    for e in moves:
        if e["type"] == "cap" and e["d"] >= SEASON_FROM:
            if e.get("to"):
                logged[e["to"]] += e["amt"] / 1e6
            if e.get("from"):
                logged[e["from"]] -= e["amt"] / 1e6
    for t in sorted(set(adj) | set(logged)):
        a, b = adj.get(t, 0), round(logged.get(t, 0), 3)
        log(f"  $ cap traded {t}: {a:+.2f}M (team cap ${caps.get(t, base) / 1e6:.2f}M)" +
            ("" if abs(a - b) < 0.001 else f"  ! the move log adds up to {b:+.2f}M"))
    if abs(sum(adj.values())) > 0.001:
        log(f"  ! team caps don't net to zero ({sum(adj.values()):+.2f}M): a cap was changed outside a trade")
    out = {t: [v] + [0] * (len(YEARS) - 1) for t, v in adj.items()}
    nxt = (snap.get("ahead") or {}).get("caps") or {}   # Fantrax's renewed league (FX.hold_season): next season's traded cap
    nb = FX.cap_base(nxt)
    for t, v in sorted(nxt.items()):
        if v != nb:
            out.setdefault(t, [0] * len(YEARS))[1] = round((v - nb) / 1e6, 3)
            log(f"  $ cap traded {t}: {(v - nb) / 1e6:+.2f}M for {YEARS[1]} (Fantrax's {snap['ahead']['year']} league)")
    return out


def apply_fantrax_league(league, weeks, players, snap, moves):
    """Fantrax is the source of truth for future pick ownership, standings, divisions and lineup-lock times."""
    if not snap:
        return
    fx = {(p["year"], p["round"], p["orig"]): p["owner"] for p in snap["picks"]}
    src = "the league server" if snap.get("source") == "league-server" else "Fantrax"
    mism = 0
    # the nightly logs of the seasons before this one (they stay in their own folders). A pick that has been used isn't on
    # Fantrax's list any more: who had it last comes from the trades on file and these
    past = [(f, x) for f, x in ((f, FX._load(os.path.join(f, "fantrax", "moves.json"), [])) for f in reversed(earlier(RAW))) if x]
    moved = {}
    for m in [m for t in league["trades"] for m in t["moves"] if m["kind"] == "pick"]:
        k = (m["year"], m["round"], m["orig"])
        moved[k] = max(moved.get(k, ""), m["date"])
    for e in [e for _, x in past for e in x if e["type"] == "pick" and e.get("to")]:
        k = (e["year"], e["round"], e["orig"])
        for pk in league["picks"]:
            if (pk["year"], pk["round"], pk["orig"]) == k and e["d"] >= moved.get(k, ""):
                pk["owner"] = e["to"]
    for pk in league["picks"]:
        k = (pk["year"], pk["round"], pk["orig"])
        if k in fx and fx[k] != pk["owner"]:
            mism += 1
            log(f"  ! pick {k[0]} R{k[1]} ({k[2]}): trade replay says {pk['owner']}, {src} says {fx[k]} (using {src})")
            pk["owner"] = fx[k]
    have = {(p["year"], p["round"], p["orig"]) for p in league["picks"]}
    added = [k for k in sorted(fx) if k not in have]  # a new draft year appears in Fantrax after each draft
    for k in added:
        league["picks"].append({"year": k[0], "round": k[1], "orig": k[2], "owner": fx[k]})
    if added:
        league["pickYears"] = sorted(set(league["pickYears"]) | {k[0] for k in added})
        log(f"  + {len(added)} picks from Fantrax in years not tracked by the trade replay")
    log(f"Picks: {src} lists {len(fx)} future picks; {mism} differ from the trade-history replay")
    league["note"] = (f"Future pick ownership comes from {src} "
                      f"(synced {snap['fetched'][:10]}) and matches the replayed "
                      f"trade history in {len(fx) - mism} of {len(fx)} picks. {_y0} picks come from the trade replay.")
    league["standings"] = snap["standings"]
    names = {p["id"]: p["n"] for p in players.values()}

    def shown(e, known):
        """A move of the log as the site has it: the player's name, his id as the site writes it."""
        e = dict(e)
        if e["type"] == "pick":
            e["n"] = f"{e['year']} R{e['round']} pick ({e['orig']})"
        elif e["type"] == "cap":
            e["n"] = f"Cap space ${e['amt'] / 1e6:.2f}M"
        else:
            e["n"] = names.get(f"*{e['id']}*") or e.get("n") or (known.get(e["id"]) or {}).get("n") or e["id"]
            e["id"] = f"*{e['id']}*"
        return e
    for folder, log_then in past:   # the trades of the seasons before this one stay in the trade history
        known = (FX._load(os.path.join(folder, "fantrax", "snapshot.json"), {}) or {}).get("names") or {}
        add_logged_trades(league, [shown(e, known) for e in log_then], trade_season)
    out = []
    # the last 400, and every move since the week before the trade deadline: the hometown discount (E.htdInfo) needs
    # all of them until the auction, and a busy spring would push the deadline's moves out of the last 400
    dl = str((CFG.get("hometownDiscount") or {}).get("tradeDeadline") or "")[:10]
    htd_from = (dt.date.fromisoformat(dl) - dt.timedelta(days=7)).isoformat() if re.match(r"\d{4}-\d{2}-\d{2}$", dl) else "9999"
    for i, e in enumerate(moves):
        if i < len(moves) - 400 and e.get("d", "") < htd_from:
            continue
        out.append(shown(e, snap["names"]))
    league["moves"] = out
    add_logged_trades(league, out)
    league["capAdj"] = team_caps(snap, out)
    league["fantrax"] = {"id": snap["league"]["id"], "url": snap["league"]["url"], "fetched": snap["fetched"],
                         "period": snap.get("period"), "teamIds": {tid: t["code"] for tid, t in snap["teams"].items()},
                         "divisions": {t["code"]: t["div"] for t in snap["teams"].values() if t.get("code")},
                         "roster": snap["league"].get("roster"), "playoffs": snap["league"].get("playoffs"),
                         "source": snap.get("source") or "fantrax",
                         # Fantrax read with the key (fx.json exists or soon will): the page asks for it only then, so a
                         # league without a key doesn't send every visitor a request that can only answer 404
                         "keyed": bool(snap.get("keyed"))}
    if snap.get("newer"):  # Fantrax lists a renewed season of the league (FX.newer_season): Data & Updates says so
        league["fantrax"]["newer"] = snap["newer"]
    # a team that took a new name in Fantrax: the site shows the one in the settings, and Commissioner Checks says so
    new = new_names(CFG, {t.get("code"): t.get("name") for t in snap["teams"].values()})
    if new:
        league["fantrax"]["renamed"] = new
    attach_locks(weeks, snap)


# ----------------------------------------------------------------------------- league (minor-league) drafts
# The league's two draft sheets had people's names in them until Dec 25, 2026; they say the team now. A sheet with a person's name still
# works, but which person runs which team isn't for a public file, so only a fingerprint of each name stands here (check_docs.js looks for them). Another name: python3 -c "import sys; sys.path.insert(0, 'tools'); import build_data as B; print(B.person_key('First Last'))"
PEOPLE = {  # person_key(name in a draft sheet) -> current GM code
    "0892e29e5fdc": "nebsnave", "0c8687d5d473": "btsay45", "11e7791cf45e": "BHHC", "15188a80c2b4": "TommyG10",
    "21f01ce32d69": "mertin", "343991dea994": "CGN", "42cf7b8e0340": "SPG", "44e973d40349": "ROO",
    "54fb3ba367e5": "BULLIES", "5bd29c296dd0": "nbracken", "6eea5b7ff15f": "BULLIES", "72016f8daa09": "M.M",
    "736b25618c2c": "mcianfra", "c05933c43011": "PuckLuck", "dd1b76d2f9ed": "Wags8210", "f7ee1930d74c": "TommyG10",
}


def person_key(name):
    return hashlib.sha256(" ".join(str(name or "").split()).lower().encode("utf-8")).hexdigest()[:12]


def person_team(name):
    """The team a draft sheet means: by its name (as in the league's own sheets since Dec 25, 2026), or by the person's."""
    return PEOPLE.get(person_key(name)) or team_code(str(name or ""))


DRAFT_NOTES = []   # what couldn't be read in the newest draft's file, for Commissioner Checks


def load_drafts(players):
    import openpyxl
    import warnings
    warnings.filterwarnings("ignore")
    files = league_files(RAW)
    out = {}
    by_id = {p["id"]: p for p in players.values()}
    by_name = {}
    for p in players.values():
        by_name.setdefault(norm_name(p["n"]), p)

    def pid_of(name, idmap):
        k = norm_name(name)
        fid = idmap.get(k)
        if fid and fid in by_id:
            return fid
        p = by_name.get(k)
        return p["id"] if p else None

    # the yearly rookie drafts (3 rounds, straight order by last season's reverse standings), 2026 on: one file a year,
    # draft_<year>_rookie.xlsx, tabs "Rookies <year>" (Fantrax id, player) and "<year> Rookie Draft", or the CSV of the Draft
    # Center's Draft day tab or of the draft room, under the name it is downloaded with (tools/draft_file.py)
    for y in range(_y0, 2025, -1):
        f_y, f_c = files.get(f"draft_{y}_rookie.xlsx"), draft_file.find(RAW, y)
        picks = []
        if f_y:
            wb = openpyxl.load_workbook(f_y, data_only=True)
            idmap, tab = {}, f"{y} Rookie Draft"
            if tab not in wb.sheetnames:
                log(f'  ! {os.path.basename(f_y)} has no tab "{tab}": the {y} draft is left out')
                continue
            for r in list(wb[f"Rookies {y}"].iter_rows(values_only=True))[1:] if f"Rookies {y}" in wb.sheetnames else []:
                if r[0] and r[1]:
                    idmap[norm_name(r[1])] = r[0]
            for r in list(wb[tab].iter_rows(values_only=True))[1:]:
                if not r[1]:
                    continue
                picks.append({"ov": int(r[1]), "rd": int(r[0]), "orig": person_team(r[2]), "owner": person_team(r[3]),
                              "n": r[5], "id": pid_of(r[5], idmap)})
        elif f_c:
            got, notes, used = draft_file.load(f_c, team_code, len(CFG["teams"]), PICK_ROUNDS)
            picks = [dict(p, id=pid_of(p["n"], {})) for p in got]
            log(f"{y} rookie draft: read from {os.path.relpath(used, ROOT)}" + (f" (of {len(f_c)} files with it)" if len(f_c) > 1 else ""))
            DRAFT_NOTES.extend(notes)
            for m in notes:
                log(f"  ! {m}")
        if not picks:
            if y == _y0:
                log(f"  ~ no {y} rookie draft on file yet (raw/<season>/league/draft_{y}_rookie.xlsx, or dynasty-puck-draft-{y}.csv from the Draft day tab, or draft-{y}.csv from the draft room)")
            continue
        out[str(y)] = {"name": f"{y} Rookie Draft", "rounds": 3, "picks": picks, "snake": False}
        miss = [p["n"] for p in picks if not p["id"]]
        log(f"{y} rookie draft: {len(picks)} picks; unmatched players: {miss}")
        bad = [p for p in picks if not p["orig"] or not p["owner"]]
        if bad:
            log(f"  ! unknown owner names in {len(bad)} picks of the {y} rookie draft")
    # 2025 initial rookie & minors draft (20-round snake)
    f25 = files.get("draft_2025_initial_minors.xlsx")
    if f25:
        wb = openpyxl.load_workbook(f25, data_only=True)
        idmap = {}
        for r in list(wb["Rookie & Minor Players"].iter_rows(values_only=True))[1:]:
            if r[0] and r[1]:
                idmap[norm_name(r[1])] = r[0]
        rows = [r for r in list(wb["2025 Offline Draft"].iter_rows(values_only=True))[1:] if r[1]]
        # owners who have since left: infer today's team from where their draftees sit now (majority vote)
        people = {}
        for r in rows:
            nm = r[2]
            if person_team(nm):
                people[nm] = person_team(nm)
                continue
            votes = Counter()
            for r2 in rows:
                if r2[2] == nm:
                    fid = pid_of(r2[3], idmap)
                    if fid and by_id[fid]["gm"]:
                        votes[by_id[fid]["gm"]] += 1
            taken = set(person_team(r3[2]) for r3 in rows if person_team(r3[2]))  # teams still run by 2025 owners
            cand = [(k, v) for k, v in votes.most_common() if k not in taken]
            people[nm] = cand[0][0] if cand else None
        for nm, code in people.items():
            if not person_team(nm):
                log(f"2025 draft: a departed owner's picks credited to {code} (inferred from where their picks are today)")
        picks = []
        for r in rows:
            picks.append({"ov": int(r[1]), "rd": int(r[0]), "orig": people.get(r[2]), "owner": people.get(r[2]),
                          "n": r[3], "id": pid_of(r[3], idmap)})
        out["2025"] = {"name": "2025 Initial Rookie & Minors Draft", "rounds": 20, "picks": picks, "snake": True}
        log(f"2025 initial draft: {len(picks)} picks; matched to current player file: {sum(1 for p in picks if p['id'])}")
    return out


# ----------------------------------------------------------------------------- main build
def main():
    if "--refresh" in sys.argv:
        API.REFRESH.update(["landing_", "sched_", "roster_", "prospects_"])
    os.makedirs(OUT, exist_ok=True)
    log(f"Dynasty Puck HQ build {dt.datetime.now().isoformat(timespec='seconds')}")

    check_setup()
    players = load_fantrax()
    if "--no-fantrax" in sys.argv:
        FX._pause["off"] = True
    fx_snap, fx_moves = FX.sync(offline="--no-fantrax" in sys.argv, log=log)
    check_league(fx_snap)
    apply_fantrax(players, fx_snap)
    apply_adp(players, offline="--no-fantrax" in sys.argv)
    sheet, act27, hist26 = load_contracts()
    weeks, h2h = load_h2h()
    log(f"Fantrax: {len(players)} players; contract sheet: {len(sheet)} rows; H2H: {len(weeks)} periods, {len(h2h)} games")

    # ---- universe: rostered, waivers, contract-sheet names, and FAs with NHL games or projections
    sheet_names = {norm_name(r["name"]) for r in sheet}
    # players who have played NHL games this season (call-ups without a preseason projection)
    now_names = set()
    for kind, key in (("skater", "skaterFullName"), ("goalie", "goalieFullName")):
        for r in API.stats_report(kind, "summary", ROS_SEASON):
            if r.get("gamesPlayed"):
                now_names.add(norm_name(r[key]))

    def relevant(p):
        return (p["gm"] or p["wv"] or p["s25"][0] > 0 or p["p26"][0] > 0 or norm_name(p["n"]) in sheet_names
                or norm_name(p["n"]) in now_names)
    players = {k: v for k, v in players.items() if relevant(v)}
    log(f"Universe: {len(players)} players ({sum(1 for p in players.values() if p['gm'])} rostered)")

    # ---- NHL ids
    sk, gk, bios = nhl_history()
    idx, known = name_index(bios)
    used, how = set(), Counter()
    last, gone = last_build(), known.pop("_gone")
    if gone:
        log(f"  ! {gone} NHL team rosters didn't come: players keep the NHL id of the last build")
    # rostered first so they get first claim on ambiguous names
    for p in sorted(players.values(), key=lambda p: (p["gm"] is None, -p["p26"][0])):
        was = (last["players"].get(p["id"]) or {}).get("nhl")
        # (with a team's roster missing, a namesake could be the only one left to match)
        pid, src = (was, "last build") if gone and was else match_player(p, idx, known, used)
        if not pid and was and was not in used:
            pid, src = was, "last build"
        if pid:
            p["nhl"] = pid
            used.add(pid)
        how[src] += 1
    unmatched = [p for p in players.values() if not p.get("nhl")]
    log(f"NHL id match: {dict(how)}; unmatched {len(unmatched)} (rostered: {sum(1 for p in unmatched if p['gm'])})")
    for p in unmatched:
        if p["gm"]:
            log(f"  ! no NHL id for rostered {p['n']} ({p['t']}, {p['gm']}, {p['ct']})")
    dup = [k for k, v in Counter(p.get("nhl") for p in players.values() if p.get("nhl")).items() if v > 1]
    for d in dup:
        log(f"  ! NHL id {d} matched twice: {[p['n'] for p in players.values() if p.get('nhl') == d]}")

    # ---- landing pages (career GP, league-by-league history, draft, bio)
    # this season's NHL games so far (the same cached date-range report season_to_date reads): a rookie with no
    # 2025-26 games and no Fantrax projection still needs his landing page (2026-12-12: 33 such players, Anton
    # Johansson at 31 games among them, were carried at 0 career games)
    cur_gp = set()
    if ROS_SEASON == SEASON_ID:
        try:
            end = (league_today() - dt.timedelta(days=1)).isoformat()
            if end >= f"{SEASON_ID // 10000}-10-01":
                sk_now, gk_now = SB.range_stats(f"{SEASON_ID // 10000}-09-01", end, max_age_days=0.5)
                cur_gp = {k for d in (sk_now, gk_now) for k, h in d.items() if h.get("gp")}
        except Exception as e:  # season_to_date reads the same report and stops the build if it is really missing
            log(f"  ! this season's games for landing pages: {e}")
    need = [p for p in players.values() if p.get("nhl") and (p["gm"] or p["wv"] or p["s25"][0] > 0 or p["p26"][0] > 0 or p["nhl"] in cur_gp)]
    lands = API.get_many([(f"{API.WEB}/player/{p['nhl']}/landing", f"landing_{p['nhl']}", landing_age(p["nhl"], 7)) for p in need], workers=10)
    leagues, kept = Counter(), 0
    for p, d in zip(need, lands):
        if (not d or not d.get("birthDate")) and page_from_last(p, last):   # (a page without its fields is no page either)
            kept += 1
            continue
        if not d:
            continue
        p["cgp_pre"], now = career_games(d)
        p["cgp"] = p["cgp_pre"] + now
        p["dob"] = d.get("birthDate")
        p["sh"] = d.get("shootsCatches")
        p["ht"] = d.get("heightInInches")
        p["wt"] = d.get("weightInPounds")
        p["nat"] = d.get("birthCountry")
        p["hs"] = 1 if d.get("headshot") else 0
        p["nt"] = d.get("currentTeamAbbrev")
        p["npos"] = d.get("position")
        p["slug"] = d.get("playerSlug")
        dd = d.get("draftDetails")
        if dd:
            p["dr"] = [dd.get("year"), dd.get("round"), dd.get("overallPick"), dd.get("teamAbbrev")]
        car = []
        young = p["ct"] in ("MNR", "ELC1") or (p.get("dob") and age_on(p["dob"]) < 24)
        for s in d.get("seasonTotals", []):
            if s.get("gameTypeId") != 2:
                continue
            lg = s.get("leagueAbbrev")
            leagues[lg] += 1
            if not young and lg != "NHL":
                continue
            team = fix_text((s.get("teamName") or {}).get("default", ""))
            if p["pos"] == "G":
                car.append([s["season"], lg, team, s.get("gamesPlayed", 0), s.get("wins") or 0,
                            round(s.get("goalsAgainstAvg") or 0, 2), round(s.get("savePctg") or 0, 3), s.get("shutouts") or 0])
            else:
                car.append([s["season"], lg, team, s.get("gamesPlayed", 0), s.get("goals") or 0, s.get("assists") or 0,
                            s.get("points") or 0, s.get("pim") or 0])
        p["car"] = car
    log(f"Landing pages: {sum(1 for d in lands if d)}/{len(need)}" + (f"; {kept} of the missing ones as the last build had them" if kept else ""))
    missing_cgp = [p for p in need if "cgp" not in p]
    for p in missing_cgp:
        if p["gm"]:
            log(f"  ! no landing for rostered {p['n']}")
    # players that never reached a landing page: career GP = 0 unless they played in 2025-26
    for p in players.values():
        if "cgp" not in p:
            p["cgp"] = p["cgp_pre"] = int(p["s25"][0])
            p["cgps"] = "est"

    # ---- NHL bulk history per player
    for p in players.values():
        nid = p.get("nhl")
        if not nid:
            continue
        b = bios.get(nid)
        if b:
            p.setdefault("dob", b["dob"])
            p.setdefault("sh", b.get("sh"))
            p.setdefault("ht", b.get("ht"))
            p.setdefault("wt", b.get("wt"))
            p.setdefault("nat", b.get("nat"))
            if b["dr"][0] and "dr" not in p:
                p["dr"] = [b["dr"][0], b["dr"][1], b["dr"][2], None]
        h = []
        if p["pos"] == "G":
            for s in HIST_SEASONS:
                r = gk.get(nid, {}).get(s)
                if r:
                    h.append([s, r["gp"], r["w"], round(r["gaa"] or 0, 2), round(r["sv"] or 0, 3), r["sho"], r["sa"], r["team"]])
        else:
            for s in HIST_SEASONS:
                r = sk.get(nid, {}).get(s)
                if r:
                    h.append([s, r["gp"], r["g"], r["a"], r["pim"], r["sog"], r["stp"], r["hit"], r["blk"], r["tk"],
                              r["sat"], round(r["pp"]), round(r["shtoi"]), r["team"]])
        p["h"] = h

    # ---- Tk / Cor projection
    beta_cor, cor_est = project_tk_cor(players, sk)
    for p in players.values():
        for row in p.get("h", []):
            if p["pos"] != "G":
                s = sk[p["nhl"]][row[0]]
                row.append(round(p["s25"][10]) if row[0] == sid(-1) and p["s25"][0] > 0 else round(cor_est(s)))

    # ---- contracts: merge sheet terms onto Fantrax rosters
    by_name = defaultdict(list)
    for r in sheet:
        by_name[norm_name(r["name"])].append(r)
    act_names = {norm_name(a["name"]): a for a in act27}
    alias = {"matthew savoie": "matt savoie", "matt savoie": "matthew savoie"}
    no_term = []
    for p in players.values():
        lc = p.pop("lc", None)
        key = norm_name(p["n"])
        rows = by_name.get(key) or by_name.get(alias.get(key, ""), [])
        # several rows: the two Elias Petterssons (by position), or a player's old deal left on the sheet above the new one
        # pasted under it after an auction or a contract call
        r = pick_row(p, rows)
        if lc and p["gm"]:  # the league server's own contract (the app is the contract sheet)
            yrs = (list(lc["y"]) + [None] * 7)[:7]
            num_yrs = sum(1 for v in yrs if isinstance(v, (int, float)))
            p["c"] = {"y": yrs, "signed": lc.get("signed"), "term": lc.get("term") or num_yrs or 1, "src": "league"}
            if r and r["act27"] and r["gm"] == p["gm"]:  # the commissioner's 2027 offseason action list stays
                p["act27"] = 1
            continue
        if r and r["ct"] != "FA" and same_deal(p, r):
            yrs = r["yrs"][:]
            # Fantrax is the source of truth for the current salary
            cur = p["sal"] / 1e6
            if p["gm"] and isinstance(yrs[0], (int, float)) and abs(yrs[0] - cur) > 0.001 and p["ct"] not in ("MNR",):
                log(f"  ~ salary differs {p['n']}: sheet {yrs[0]} vs Fantrax {cur}")
            p["c"] = {"y": yrs, "signed": r["signed"], "term": r["term"], "src": "sheet"}
            if r["gm"] == p["gm"] and r["ct"] != p["ct"]:
                # Fantrax's contract type wins, but the commissioner should see the disagreement (Commissioner Checks):
                # e.g. Colby Barlow, BID $0 on Fantrax (below the $1M minimum) and MNR on the sheet (cap audit 2026-12-13)
                p["c"]["sct"] = r["ct"]
                log(f"  ! contract type differs {p['n']} ({p['gm']}): Fantrax {p['ct']} ${p['sal'] / 1e6:.2f}M, sheet {r['ct']} (using Fantrax)")
            if r["act27"]:
                p["act27"] = 1
        elif p["gm"]:
            # not on the contract sheet (signed/claimed after the sheet was made): derive from Fantrax
            cur = round(p["sal"] / 1e6, 3)
            term = 1
            if p["ct"] == "MNR":
                yrs = [0.0] + [None] * 6
            elif p["ct"] == "ELC1":
                yrs = [1.5, 1.5, "RFA"] + [None] * 4
            elif p["ct"] == "FA":
                yrs = [cur, "UFA | BID"] + [None] * 5
            else:  # BID / RFA1 with no sheet row: a 2026 auction BID's term follows the $104M bands
                term = band_term(cur) if p["ct"] == "BID" else 1
                yrs = ([cur] * term + ["UFA | BID" if p["ct"] == "BID" else "RFA"] + [None] * 7)[:7]
                no_term.append((p, term))
            p["c"] = {"y": yrs, "signed": _y0, "term": term if p["ct"] not in ("MNR", "ELC1", "FA") else (2 if p["ct"] == "ELC1" else 1),
                      "src": "fantrax"}
        else:
            p["c"] = None
        if p.get("c") and p["gm"] and p["ct"] != "MNR" and isinstance(p["c"]["y"][0], (int, float)):
            p["c"]["y"][0] = round(p["sal"] / 1e6, 3)
    for p, term in no_term:
        log(f"  ~ not on contract sheet; term {term} yr from the {_y0} auction bands: {p['n']} {p['gm']} {p['ct']} ${p['sal'] / 1e6:.2f}M")

    # ---- sanity: payrolls, rosters
    log(f"Payroll check ({SEASON_LABEL}): Fantrax salary vs contract sheet column")
    sheet_pay = defaultdict(float)
    for r in sheet:
        if r["gm"] and isinstance(r["yrs"][0], (int, float)):
            sheet_pay[r["gm"]] += r["yrs"][0]
    fx_pay = defaultdict(float)
    ir_pay = defaultdict(float)
    counts = defaultdict(Counter)
    for p in players.values():
        if p["gm"]:
            fx_pay[p["gm"]] += p["sal"] / 1e6
            counts[p["gm"]][p["ct"]] += 1
            if (p.get("fs") == "IR" and CFG.get("irCapExempt", True)) or (p.get("fs") == "M" and CFG.get("minorsCapExempt", True)):
                ir_pay[p["gm"]] += p["sal"] / 1e6  # off this season's cap: IR and Minors slots
    for code, name in GMS:
        diff = fx_pay[code] - sheet_pay[code]
        flag = "" if abs(diff) < 0.01 else f"   <- differs by {diff:+.2f}M (Fantrax is current)"
        over = "  OVER CAP" if fx_pay[code] - ir_pay[code] > CAP / 1e6 else ""
        if ir_pay[code]:
            over += f"  (IR relief ${ir_pay[code]:.2f}M)"
        log(f"  {code:9s} Fantrax ${fx_pay[code]:6.2f}M  sheet ${sheet_pay[code]:6.2f}M  "
            f"{dict(counts[code])}{flag}{over}")
    for r in sheet:
        if r["gm"] and not any(norm_name(p["n"]) == norm_name(r["name"]) or
                               alias.get(norm_name(p["n"])) == norm_name(r["name"]) for p in players.values() if p["gm"]):
            if not re.search(r"\((F|D)\)", r["name"]):
                log(f"  ~ on contract sheet ({r['gm']}) but not on a Fantrax roster: {r['name']}")

    # category reconciliation: 2G+A, Pt-D only for D
    bad_ptd = [p["n"] for p in players.values() if p["kind"] == "S" and p["pos"] == "F" and p["s25"][1] > 0]
    if bad_ptd:
        log(f"  ! forwards with Pt-D > 0 (dual F,D?): {bad_ptd[:10]}")
    bad = [p["n"] for p in players.values() if p["kind"] == "S" and p["pos"] == "D" and p["s25"][0] > 0 and
           abs(p["s25"][1] - (p["s25"][2] + p["s25"][3])) > 0.5]
    log(f"Category reconcile: D-men whose Pt-D != G+A ({sy(-1)}): {len(bad)} {bad[:8]}")
    ghist = [p for p in players.values() if p["kind"] == "G" and p.get("h") and p["s25"][0] > 0]
    g_ok = sum(1 for p in ghist if p["h"][-1][0] == sid(-1) and p["h"][-1][1] == p["s25"][0] and p["h"][-1][2] == p["s25"][1])
    log(f"Goalie reconcile: {sy(-1)} GP & W match NHL for {g_ok}/{len(ghist)}")
    s_hist = [p for p in players.values() if p["kind"] == "S" and p.get("h") and p["s25"][0] > 0 and p["h"][-1][0] == sid(-1)]
    fields = [(2, 2, "G"), (3, 3, "A"), (4, 4, "PIM"), (5, 5, "SOG"), (6, 6, "STP"), (7, 7, "Hit"), (8, 8, "Blk"), (9, 9, "Tk")]
    for fi, hi, nm in fields:
        ok = sum(1 for p in s_hist if abs(p["s25"][fi] - p["h"][-1][hi]) <= 0.5)
        log(f"  {nm:4s} Fantrax {sy(-1)} == NHL: {ok}/{len(s_hist)}")
        if nm == "SOG" and not API.OFFLINE and len(s_hist) > 200 and ok < len(s_hist) / 2:   # (every player's shots differ: it's another season's file)
            raise SystemExit(f"Not everything for {sy(0)} is there yet, so the site stays as it was. Missing or wrong: "
                             f"{fx_name('Skaters_Official', -1)} doesn't hold {sy(-1)}'s stats (only {ok} of {len(s_hist)} players have the shots the NHL has for them) {CHECKLIST}")

    # ---- NHL schedule -> fantasy weeks
    wk_of = {}
    for w in weeks:
        d = dt.date.fromisoformat(w["start"])
        while d <= dt.date.fromisoformat(w["end"]):
            wk_of[d.isoformat()] = w["n"]
            d += dt.timedelta(days=1)
    season_start = dt.date.fromisoformat(weeks[0]["start"])
    sched = {}
    team_games = {}
    for t in API.NHL_TEAMS:
        d = API.club_schedule(t) or {}
        gl = [g for g in d.get("games", []) if g.get("gameType") == 2]
        team_games[t] = len(gl)
        rows = []
        for g in gl:
            day = (dt.date.fromisoformat(g["gameDate"]) - season_start).days
            home = g["homeTeam"]["abbrev"] == t
            opp = g["awayTeam"]["abbrev"] if home else g["homeTeam"]["abbrev"]
            rows.append([day, opp, 1 if home else 0])
        old = (last["nhl"].get("sched") or {}).get(t) or []
        if len(rows) < 0.9 * len(old):
            log(f"  ! {t}: {len(rows)} games on the schedule the NHL sent, {len(old)} in the last build: the last one kept")
            rows = old
        sched[t] = rows
    log(f"NHL schedule: games per team {Counter(team_games.values())}")
    if not any(sched.values()):   # (every week would show no games, and every projection zero)
        raise SystemExit(f"The NHL sent no {sy(0)} schedule (it is published in July): the site stays as it was, and the next refresh tries again")
    outside = sum(1 for t, rows in sched.items() for r in rows
                  if (season_start + dt.timedelta(days=r[0])).isoformat() not in wk_of)
    log(f"NHL games outside the fantasy calendar: {outside}")

    # ---- last season's NHL team strength (for strength-of-schedule): goals for/against per game
    tstr = {}
    try:
        d = API.team_season(sid(-1), "summary", f"stats_team_summary_{sid(-1)}")
        abbr = {}
        tl = API.get(f"{API.STATS}/team", "stats_team_list") or {}
        for t in tl.get("data", []):
            abbr[t["id"]] = t["triCode"]
        for r in (d or {}).get("data", []):
            tri = abbr.get(r["teamId"])
            if tri:
                tstr[tri] = [round(r["goalsForPerGame"], 2), round(r["goalsAgainstPerGame"], 2),
                             round(r.get("shotsForPerGame") or 0, 1), round(r.get("shotsAgainstPerGame") or 0, 1)]
        if "UTA" not in tstr and "ARI" in tstr:
            tstr["UTA"] = tstr["ARI"]
    except Exception as e:
        log(f"  ! team strength fetch failed: {e}")
    if len(tstr) < len(last["nhl"].get("str") or {}):   # last season's numbers: the same as last night's
        tstr = last["nhl"]["str"]

    opp = opponent_factors() or last["nhl"].get("opp")
    attach_depth(players)
    today = league_today()
    avail, avail_long, avail_inj = availability(players, sched, season_start, weeks, today) if ROS_SEASON == SEASON_ID else ({}, {}, {})
    NROS["date"] = nhl_roster_flags(players, today) if ROS_SEASON == SEASON_ID else None
    ros_n = season_to_date(players, sk, cor_est, sched, season_start, avail, avail_long, avail_inj)
    # career games run through the same night as his season line (a player page read during tonight's games, or a copy a few
    # days old, doesn't); an estimated career (no landing page) counts at least this season's games
    for p in players.values():
        if ROS_SEASON == SEASON_ID and p.get("ytd"):
            p["cgp"] = int(p["cgp_pre"] + p["ytd"][0])
    form = recent_form(players, cor_est)
    score, hist = weekly_results(players, weeks, fx_snap, beta_cor)
    league = load_trades(players)
    league["score"] = score
    league["hist"] = hist
    league["fxWeeks"] = fx_week_scores(h2h)
    league["ros"] = {"n": ros_n, "k": ROS_K, "kG": ROS_K_G, "season": ROS_SEASON, "gMix": ROS_G_MIX, "shPrior": SH_PRIOR, "sogAtt": ROS_SOG_ATT if SOG_ATT["on"] else None, "kNew": ROS_K_NEW if ROS_K_NEW[0] < 1 else None,   # (None: left out, so no page says it's in)
                     "tk": {str(k): v for k, v in TK_LEVEL.items()}, "shrink": ROS_SHRINK, "shrinkG": ROS_SHRINK_G, "ice": ROS_ICE or None, "shrinkMu": SHRINK_MU}
    if avail:
        league["ros"]["av"], league["ros"]["avG"], league["ros"]["avPart"] = AV_SK, AV_G, AV_PART
        if os.path.exists(INJ_CURVES):   # injury return curves for the engine's week-by-week games (E.games)
            doc = json.load(open(INJ_CURVES, encoding="utf-8"))
            league["ros"]["inj"] = {"curves": {g: [round(x, 3) for x in c] for g, c in doc["curves"].items()},
                                    "lists": doc.get("lists"), "gamesTo": doc.get("games_to"), "minPre": doc.get("min_pre")}
    league["form"] = form
    apply_fantrax_league(league, weeks, players, fx_snap, fx_moves)
    league["penalties"] = cap_penalties(players, sheet, fx_moves)
    league["grads"] = graduates(players, FX._load(FX.SLOTS, {}), dt.date.today().isoformat())
    league["drafts"] = load_drafts(players)
    build_prospects(players, act27, hist26, bios, leagues)
    league["auctions"] = auction_records()
    write_league(players, weeks, h2h, sched, tstr, sheet, act27, beta_cor, league, opp)
    write_calendars(weeks, h2h)
    for m in LEAGUE_NOTES.get("setNotes", []):
        log(f"  ! config/league.json: {m}")
        if os.environ.get("GITHUB_ACTIONS") == "true":
            print(f"::warning title=config/league.json::{m}")
    write_aging(sk, bios, gk)
    write_comps(players, sk, bios, gk)
    with open(os.path.join(ROOT, "tools", "build_report.txt"), "w", encoding="utf-8") as f:
        f.write("\n".join(REPORT) + "\n")
    print("wrote tools/build_report.txt")


# ----------------------------------------------------------------------------- prospects file
def build_prospects(players, act27, hist26, bios, leagues):
    log("Leagues seen in player histories (top 40): " + ", ".join(f"{k}:{v}" for k, v in leagues.most_common(40)))
    unmapped = [k for k, v in leagues.most_common(80) if nhle_factor(k) is None]
    log(f"Leagues without an NHLe factor (shown without NHLe): {unmapped}")

    # this summer's NHL draft (NHL API) + pre-draft scouting notes when there is a file (prospect-app/draft_2026.csv)
    notes, notes_csv = {}, os.path.join(ROOT, "legacy", "prospect-app", f"draft_{_y0}.csv")
    if os.path.exists(notes_csv):
        with open(notes_csv, encoding="utf-8") as f:
            for r in csv.DictReader(f):
                notes[norm_name(r["Player"])] = r
    d, was = API.draft_picks(_y0) or {}, last_build()["picks"]
    d.setdefault("picks", [])
    by_name = {norm_name(p["n"]): p for p in players.values()}
    picks = []
    jobs = []
    for pk in d["picks"]:
        if "firstName" not in pk:  # forfeited pick
            continue
        name = pk["firstName"]["default"] + " " + pk["lastName"]["default"]
        rec = {"ov": pk["overallPick"], "rd": pk["round"], "pr": pk["pickInRound"], "team": pk["teamAbbrev"],
               "n": name, "pos": pk.get("positionCode"), "nat": pk.get("countryCode"), "ht": pk.get("height"),
               "wt": pk.get("weight"), "lg": pk.get("amateurLeague"), "club": pk.get("amateurClubName")}
        fp = next((by_name[k] for k in name_keys(name) if k in by_name), None)
        if fp:
            rec["fid"] = fp["id"]
            rec["gm"] = fp["gm"]
            if fp.get("nhl"):
                rec["nhl"] = fp["nhl"]
        nt = next((notes[k] for k in name_keys(name) if k in notes), None)
        rec["n"] = re.sub(r"^(\S+)\s*\((.+?)\)\s*", r"\2 ", name) if "(" in name else name
        if nt:
            rec["pre"] = {"rank": int(num(nt["Rank"])), "lg": nt["League"], "gp": int(num(nt["GP"])), "g": int(num(nt["G"])),
                          "a": int(num(nt["A"])), "pts": int(num(nt["Pts"])), "nhle": num(nt["NHLe"]), "size": nt["Size"],
                          "tier": nt["Fantasy_Tier"], "style": nt["Style"], "cats": nt["Fantasy_Cats"],
                          "note": nt["Scouting_Note"], "trend": nt["Trend"], "stock": nt["Stock_Note"]}
        picks.append(rec)
    # find NHL ids for draftees not already known, then their landing pages (league histories)
    for rec in picks:
        if "nhl" in rec:
            continue
        o = was.get(rec["ov"]) or {}
        if o.get("n") == rec["n"] and o.get("nhl"):   # found on an earlier night
            rec["nhl"] = o["nhl"]
            continue
        res = API.search_player(strip_accents(rec["n"])) or API.search_player(norm_name(rec["n"]).split()[-1]) or []
        for r in res:
            if norm_name(r["name"]) == norm_name(rec["n"]):
                rec["nhl"] = int(r["playerId"])
                break
    lands = API.get_many([(f"{API.WEB}/player/{r['nhl']}/landing", f"landing_{r['nhl']}", landing_age(r["nhl"], 14)) for r in picks if r.get("nhl")], workers=10)
    it = iter(lands)
    wrong = []
    for rec in picks:
        if not rec.get("nhl"):
            continue
        dd = next(it)
        if not dd:   # his page didn't come: as the last build had it
            o = was.get(rec["ov"]) or {}
            if o.get("nhl") == rec["nhl"]:
                rec.update({k: o[k] for k in ("dob", "sh", "car") if o.get(k)})
            continue
        # a name search can land on an older player with the same name: the page must be a draftee of this class
        # (drafted this summer, or no draft record and born 23 years before it or later: 2003 for the 2026 draft)
        dyear = (dd.get("draftDetails") or {}).get("year")
        born = int((dd.get("birthDate") or "0")[:4] or 0)
        if (dyear and dyear != _y0) or (not dyear and born and born < _y0 - 23) or (born and born < _y0 - 26):
            wrong.append(f"{rec['n']} (#{rec['ov']}) matched NHL id {rec['nhl']}, born {dd.get('birthDate')}, drafted {dyear}")
            if "fid" not in rec:
                del rec["nhl"]
            continue
        rec["dob"] = dd.get("birthDate")
        rec["sh"] = dd.get("shootsCatches")
        car = []
        for s in dd.get("seasonTotals", []):
            if s.get("gameTypeId") != 2:
                continue
            team = fix_text((s.get("teamName") or {}).get("default", ""))
            if rec["pos"] == "G":
                car.append([s["season"], s.get("leagueAbbrev"), team,
                            s.get("gamesPlayed", 0), s.get("wins") or 0, round(s.get("goalsAgainstAvg") or 0, 2),
                            round(s.get("savePctg") or 0, 3), s.get("shutouts") or 0])
            else:
                car.append([s["season"], s.get("leagueAbbrev"), team,
                            s.get("gamesPlayed", 0), s.get("goals") or 0, s.get("assists") or 0, s.get("points") or 0,
                            s.get("pim") or 0])
        rec["car"] = car
    if not picks and was:   # the NHL's list didn't come: last night's class, with tonight's owners
        log(f"  ! {_y0} draft: no picks from the NHL; the last build's kept")
        for o in was.values():
            fp = next((by_name[k] for k in name_keys(o["n"]) if k in by_name), None)
            picks.append(dict(o, gm=fp["gm"], fid=fp["id"]) if fp else {k: v for k, v in o.items() if k not in ("gm", "fid")})
    log(f"{_y0} draft: {len(picks)} picks, {sum(1 for r in picks if r.get('pre'))} with scouting notes, "
        f"{sum(1 for r in picks if r.get('gm'))} on league rosters, {sum(1 for r in picks if r.get('car'))} with histories")
    for w in wrong:
        log(f"  ~ {_y0} draft: dropped a wrong name match: {w}")
    missing_notes = [n for n in notes if not any(n in name_keys(r["n"]) for r in picks)]
    if missing_notes:
        log(f"  ~ scouted pre-draft but not drafted / name mismatch: {missing_notes}")

    boards = {}
    for y in (_y0 + 1, _y0 + 2, _y0 + 3):
        path = os.path.join(RESEARCH, f"board_{y}.json")
        if os.path.exists(path):
            with open(path, encoding="utf-8") as f:
                boards[y] = json.load(f)
            # flag any board prospect already owned in the league
            for b in boards[y].get("players", []):
                fp = by_name.get(norm_name(b["name"]))
                if fp and fp["gm"]:
                    b["gm"] = fp["gm"]
                    b["fid"] = fp["id"]
    extra = {}
    for nm in ("injuries", "depth", "notes", "wjc"):
        path = os.path.join(RESEARCH, f"{nm}.json")
        if os.path.exists(path):
            with open(path, encoding="utf-8") as f:
                extra[nm] = json.load(f)
    if extra.get("wjc"):   # the scores and playoff pairings read from NHL.com so far (tools/research/wjc_results.py)
        try:
            sys.path.insert(0, RESEARCH)
            import wjc_results
            wjc_results.apply(extra["wjc"])
        except Exception as e:
            print("  ! World Juniors results not added:", e)
    # the player each Daily Faceoff name stands for, so the Injuries & Depth page doesn't match by name alone (two
    # Elias Petterssons in Vancouver); depth charts publish an id only for names more than one player has
    find = dfo_matcher(players, extra.get("depth"))
    date_injuries((extra.get("injuries") or {}).get("items", []), find, league_today().isoformat())
    for it in (extra.get("injuries") or {}).get("items", []):
        p = find(it.get("team", ""), it.get("name", ""), it.get("pos"))
        if p:
            it["id"] = p["id"]
    n_name = Counter(norm_name(p["n"]) for p in players.values())
    for t, d in ((extra.get("depth") or {}).get("teams") or {}).items():
        pos = d.pop("pos", None) or {}
        ids = {}
        for nm in pos:
            if n_name[norm_name(nm)] > 1:
                p = find(t, nm, pos[nm])
                if p:
                    ids[nm] = p["id"]
        if ids:
            d["ids"] = ids

    out = {"nhle": NHLE, "nhleAlias": NHLE_ALIASES, f"draft{_y0}": picks, "boards": boards}
    with open(os.path.join(OUT, "prospects.js"), "w", encoding="utf-8") as f:
        f.write("/* generated by tools/build_data.py - do not edit */\nwindow.DP=window.DP||{};DP.prospects=")
        json.dump(out, f, separators=(",", ":"), ensure_ascii=False)
        f.write(";\n")
    with open(os.path.join(OUT, "research.js"), "w", encoding="utf-8") as f:
        f.write("/* generated by tools/build_data.py from tools/research/*.json */\nwindow.DP=window.DP||{};DP.research=")
        json.dump(extra, f, separators=(",", ":"), ensure_ascii=False)
        f.write(";\n")


# ----------------------------------------------------------------------------- league file
def team_slug(code):
    return re.sub(r"[^A-Za-z0-9]", "", code)


AGING_KEYS = ["pts", "g", "a", "pim", "sog", "stp", "hit", "blk", "tk", "toi"]


AGING_GKEYS = ["w", "sv"]  # goalies: wins per game and save % (GAA and shutouts depend mostly on the team: their curves are noise)
AGING_HIST = os.path.join(ROOT, "raw", "nhl-history")
AGING_G_KSHOTS, AGING_G_KGP = 3000, 40  # shots / games at which one goalie season is half signal, half noise


def fill_history_gaps():
    """Keep the stored history joined to the nightly window: when HIST_SEASONS moves on (a new season), the season that
    drops out of it is fetched once into raw/nhl-history (the nightly workflow commits it), so the ten seasons stay
    consecutive."""
    if not os.path.isdir(AGING_HIST):
        return
    have = sorted(int(fn[:-5]) for fn in os.listdir(AGING_HIST) if fn.endswith(".json") and fn[:-5].isdigit())
    if not have:
        return
    want = list(range(have[0], HIST_SEASONS[0], 10001))
    missing = [s for s in want if s not in have]
    if not missing:
        return
    import importlib.util
    spec = importlib.util.spec_from_file_location("aging_history", os.path.join(ROOT, "tools", "research", "aging_history.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    for s in missing:
        try:
            doc = mod.fetch(s)
        except Exception as e:  # network trouble: try again tomorrow, the curves just skip that pair
            log(f"  ! history season {s} not fetched: {e}")
            continue
        if len(doc["sk"]) < 500:
            log(f"  ! history season {s}: only {len(doc['sk'])} skaters; not stored")
            continue
        with open(os.path.join(AGING_HIST, f"{s}.json"), "w", encoding="utf-8") as fh:
            json.dump(doc, fh, separators=(",", ":"))
        log(f"History: stored season {s} in raw/nhl-history ({len(doc['sk'])} skaters)")


def aging_history():
    """Older seasons for the aging curves (raw/nhl-history/<season>.json from tools/research/aging_history.py; past
    seasons don't change). -> (sk {pid: {season: row}}, gk {pid: {season: row}}, bios {pid: {dob, pos}})."""
    sk, gk, bios = defaultdict(dict), defaultdict(dict), {}
    if not os.path.isdir(AGING_HIST):
        return sk, gk, bios
    for fn in sorted(os.listdir(AGING_HIST)):
        if not fn.endswith(".json"):
            continue
        with open(os.path.join(AGING_HIST, fn), encoding="utf-8") as fh:
            d = json.load(fh)
        s, fs, fg = d["season"], d["fields"]["sk"], d["fields"]["g"]
        for pid, row in d["sk"].items():
            sk[int(pid)][s] = dict(zip(fs, row))
        for pid, row in d["g"].items():
            gk[int(pid)][s] = dict(zip(fg, row))
        for pid, b in d["bios"].items():
            bios.setdefault(int(pid), {"dob": b[0], "pos": b[1], "name": b[2] if len(b) > 2 else None})
    return sk, gk, bios


def merged_history(sk, gk, bios):
    """The nightly four seasons plus the stored older ones -> (sk_all, gk_all, bio, seasons)."""
    fill_history_gaps()
    hsk, hgk, hbios = aging_history()
    sk_all, gk_all = defaultdict(dict), defaultdict(dict)
    for src, dst in ((hsk, sk_all), (sk, sk_all), (hgk, gk_all), (gk or {}, gk_all)):
        for pid, by in src.items():
            dst[pid].update(by)
    bio = dict(hbios)
    bio.update(bios)
    return sk_all, gk_all, bio, sorted({s for by in sk_all.values() for s in by})


def skater_league_rates(sk_all, bio, min_gp=20):
    """{(season, 'F'|'D'): per-game rate of each AGING_KEYS stat over skaters with min_gp+ GP}."""
    tot = defaultdict(lambda: [0.0] * (len(AGING_KEYS) + 1))
    for pid, by in sk_all.items():
        b = bio.get(pid) or {}
        if b.get("pos") in (None, "G"):
            continue
        pos = "D" if b.get("pos") == "D" else "F"
        for s, x in by.items():
            if x["gp"] >= min_gp:
                t = tot[(s, pos)]
                for i, k in enumerate(AGING_KEYS):
                    t[i] += x[k]
                t[-1] += x["gp"]
    return {key: [v / t[-1] if t[-1] else 0 for v in t[:-1]] for key, t in tot.items()}


def _goalie_rates(x):
    """Per-game wins and shutouts, save %, GAA from a season row (None without shots or minutes)."""
    if not x.get("sa") or not x.get("toi") or not x.get("gp"):
        return None
    return {"w": x["w"] / x["gp"], "sho": x["sho"] / x["gp"], "sv": 1 - x["ga"] / x["sa"], "gaa": x["ga"] * 60.0 / x["toi"]}


def write_aging(sk, bios, gk=None, min_gp=20):
    """Aging curves for our categories (the delta method): every NHL player with two straight seasons of 20+ GP, from
    the nightly bulk reports (HIST_SEASONS) plus the older seasons in raw/nhl-history, grouped by position (F, D, G)
    and age on Dec 31 of the first season. For each age, the weighted sums of his per-game rates in the first and the
    second season (weight = harmonic mean of the two GPs), so the page can chain the ratios into a curve. Rates are
    relative to the league's that season and position (goalies: wins per game and save %, relative to the league's goalies; the first season shrunk toward the league
    for regression to the mean). Everyone who played is in it (not just players on today's rosters), but a player has to stay in
    the NHL for the second season to count, so decline is understated. -> data/aging.js"""
    sk_all, gk_all, bio, seasons = merged_history(sk, gk, bios)
    out = {"F": {}, "D": {}, "G": {}}
    seen, seen_g = set(), set()
    # league rate per game by season and position (20+ GP): rates are divided by it, so league-wide changes in
    # scoring or in how a stat is recorded (takeaways, hits) aren't read as aging
    lg = skater_league_rates(sk_all, bio, min_gp)

    def add(pos, age, w, ra, rb):
        t = out[pos].setdefault(str(age), {"n": 0, "w": 0.0, "a": [0.0] * len(ra), "b": [0.0] * len(rb)})
        t["n"] += 1
        t["w"] += w
        for i in range(len(ra)):
            t["a"][i] += w * ra[i]
            t["b"][i] += w * rb[i]

    # survivor bias: a player with min_gp+ games in s and fewer (or none) in s+1 counts, in the "dropouts" sums, as
    # falling to replacement level: the average league-relative rate of the bottom quarter by ice time per game at his
    # position in s+1, in each category no higher than his own rate in s. The page can add these to the survivors'.
    repl = {}
    for (s, pos), la in lg.items():
        pool = [by[s] for pid, by in sk_all.items() if s in by and by[s]["gp"] >= min_gp and (bio.get(pid) or {}).get("pos") not in (None, "G")
                and ("D" if bio[pid]["pos"] == "D" else "F") == pos]
        pool.sort(key=lambda x: x["toi"] / x["gp"])
        q = pool[:max(1, len(pool) // 4)]
        repl[(s, pos)] = [sum(x[k] / x["gp"] / la[i] for x in q) / len(q) if la[i] else 0 for i, k in enumerate(AGING_KEYS)]
    season_set, n_drop = set(seasons), 0

    def add_drop(pos, age, w, ra, rb):
        t = out[pos].setdefault(str(age), {"n": 0, "w": 0.0, "a": [0.0] * len(ra), "b": [0.0] * len(rb)})
        t["dn"] = t.get("dn", 0) + 1
        t["dw"] = t.get("dw", 0.0) + w
        t.setdefault("da", [0.0] * len(ra))
        t.setdefault("db", [0.0] * len(rb))
        for i in range(len(ra)):
            t["da"][i] += w * ra[i]
            t["db"][i] += w * rb[i]

    for pid, by in sk_all.items():
        b = bio.get(pid) or {}
        if not b.get("dob") or b.get("pos") in (None, "G"):
            continue
        pos = "D" if b.get("pos") == "D" else "F"
        for s in seasons:
            x, y = by.get(s), by.get(s + 10001)
            if x and x["gp"] >= min_gp and s + 10001 in season_set and (not y or y["gp"] < min_gp) and (s + 10001, pos) in repl:
                la = lg[(s, pos)]
                ra = [x[k] / x["gp"] / la[i] if la[i] else 0 for i, k in enumerate(AGING_KEYS)]
                # never better than he was: fringe players pile up hits and PIM, so replacement level is capped at his own
                rb = [min(ra[i], r) for i, r in enumerate(repl[(s + 10001, pos)])]
                add_drop(pos, years_old(b["dob"], f"{s // 10000}-12-31"), 2.0 / (1.0 / x["gp"] + 1.0 / min_gp), ra, rb)
                n_drop += 1
            if not x or not y or x["gp"] < min_gp or y["gp"] < min_gp:
                continue
            la, lb = lg[(s, pos)], lg[(s + 10001, pos)]
            add(pos, years_old(b["dob"], f"{s // 10000}-12-31"), 2.0 / (1.0 / x["gp"] + 1.0 / y["gp"]),
                [x[k] / x["gp"] / la[i] if la[i] else 0 for i, k in enumerate(AGING_KEYS)],
                [y[k] / y["gp"] / lb[i] if lb[i] else 0 for i, k in enumerate(AGING_KEYS)])
            seen.add(pid)
    # goalies: league rates over goalies with 20+ GP that season (save % and GAA from the totals)
    gt = defaultdict(lambda: {"gp": 0, "w": 0, "sho": 0, "ga": 0, "sa": 0, "toi": 0.0})
    for pid, by in gk_all.items():
        for s, x in by.items():
            if x.get("gp", 0) >= min_gp and x.get("sa") and x.get("toi"):
                t = gt[s]
                for k in t:
                    t[k] += x[k]
    glg = {s: {"w": t["w"] / t["gp"], "sho": t["sho"] / t["gp"], "sv": 1 - t["ga"] / t["sa"], "gaa": t["ga"] * 60.0 / t["toi"]}
           for s, t in gt.items() if t["gp"]}

    def grel(r, L):
        return [r["w"] / L["w"] if L["w"] else 0, r["sv"] / L["sv"]]

    for pid, by in gk_all.items():
        b = bio.get(pid) or {}
        if not b.get("dob"):
            continue
        for s in seasons:
            x, y = by.get(s), by.get(s + 10001)
            if not x or not y or x.get("gp", 0) < min_gp or y.get("gp", 0) < min_gp or s not in glg or s + 10001 not in glg:
                continue
            ra, rb = _goalie_rates(x), _goalie_rates(y)
            if not ra or not rb:
                continue
            # regression to the mean: a goalie keeps his 20+ games after a good season and then falls back, which would
            # read as decline at every age. The first season is shrunk toward the league (save % and GAA by shots faced,
            # about half signal at AGING_G_KSHOTS shots; wins by games, half at AGING_G_KGP) before the ratio.
            rs, rg = x["sa"] / (x["sa"] + AGING_G_KSHOTS), x["gp"] / (x["gp"] + AGING_G_KGP)
            a1 = grel(ra, glg[s])
            a1 = [1 + rg * (a1[0] - 1), 1 + rs * (a1[1] - 1)]
            add("G", years_old(b["dob"], f"{s // 10000}-12-31"), 2.0 / (1.0 / x["gp"] + 1.0 / y["gp"]), a1, grel(rb, glg[s + 10001]))
            seen_g.add(pid)
    for pos in out:
        for t in out[pos].values():
            t["w"] = round(t["w"], 2)
            t["a"] = [round(v, 4) for v in t["a"]]
            t["b"] = [round(v, 4) for v in t["b"]]
            if "dn" in t:
                t["dw"] = round(t["dw"], 2)
                t["da"] = [round(v, 4) for v in t["da"]]
                t["db"] = [round(v, 4) for v in t["db"]]
    doc = {"built": dt.datetime.now().strftime("%Y-%m-%dT%H:%M"), "seasons": seasons, "minGP": min_gp, "rel": True,
           "keys": AGING_KEYS, "gkeys": AGING_GKEYS, "players": len(seen), "goalies": len(seen_g), "dropouts": n_drop, "F": out["F"], "D": out["D"], "G": out["G"]}
    with open(os.path.join(OUT, "aging.js"), "w", encoding="utf-8") as f:
        f.write("/* generated by tools/build_data.py - do not edit */\nwindow.DP=window.DP||{};DP.aging=" + json.dumps(doc, separators=(",", ":")) + ";\n")
    log(f"Aging curves: {len(seen)} skaters and {len(seen_g)} goalies over {len(seasons)} seasons, "
        f"{sum(t['n'] for p in ('F', 'D') for t in out[p].values())} skater / {sum(t['n'] for t in out['G'].values())} goalie season pairs")


COMP_N = 8


def write_comps(players, sk, bios, gk=None, min_gp=20):
    """Historical comparables: for every current skater with 20+ GP last season, the COMP_N most similar NHL seasons
    (one per player, his closest) by players of the same position and about the same age (within a year, from the
    stored and nightly history), and
    what those players did the next two seasons. Similarity = distance between per-game rates in our categories and
    ice time, each relative to the league that season (z-scored over the candidate seasons) plus half a unit per year of
    age difference. Outcome = points per game in the next two seasons (-1 = fewer than min_gp games or out of the NHL;
    null = not played yet). A record of what happened to similar players, not a projection. -> data/comps.js"""
    sk_all, gk_all, bio, seasons = merged_history(sk, gk, bios)
    base = SEASON_ID - 10001
    lg = skater_league_rates(sk_all, bio, min_gp)

    def feats(x, s, pos):
        la = lg.get((s, pos))
        return [x[k] / x["gp"] / la[i] if la and la[i] else 0 for i, k in enumerate(AGING_KEYS)] if la else None

    def outcome(by, s):
        if s > base:
            return None
        y = by.get(s)
        return round(y["pts"] / y["gp"], 3) if y and y["gp"] >= min_gp else -1

    cand = {"F": [], "D": []}
    for pid, by in sk_all.items():
        b = bio.get(pid) or {}
        if not b.get("dob") or b.get("pos") in (None, "G"):
            continue
        pos = "D" if b.get("pos") == "D" else "F"
        for s, x in by.items():
            if x["gp"] < min_gp or s + 10001 > base:
                continue
            f = feats(x, s, pos)
            if f:
                cand[pos].append((pid, s, years_old(b["dob"], f"{s // 10000}-12-31"), f, round(x["pts"] / x["gp"], 3),
                                  outcome(by, s + 10001), outcome(by, s + 20002), x.get("team")))
    stat = {}
    for pos, C in cand.items():
        n = len(C) or 1
        m = [sum(c[3][i] for c in C) / n for i in range(len(AGING_KEYS))]
        sd = [max(1e-9, (sum((c[3][i] - m[i]) ** 2 for c in C) / n) ** 0.5) for i in range(len(AGING_KEYS))]
        stat[pos] = (m, sd)
    by_id, names, n_players = {}, {}, 0
    for p in players.values():
        nid = p.get("nhl")
        if p.get("kind") != "S" or not nid or nid not in sk_all:
            continue
        x, b = sk_all[nid].get(base), bio.get(nid) or {}
        if not x or x["gp"] < min_gp or not b.get("dob") or b.get("pos") in (None, "G"):
            continue
        pos = "D" if b.get("pos") == "D" else "F"
        f, age = feats(x, base, pos), years_old(b["dob"], f"{base // 10000}-12-31")
        if not f:
            continue
        m, sd = stat[pos]
        z = [(f[i] - m[i]) / sd[i] for i in range(len(f))]
        best = []
        for c in cand[pos]:
            if c[0] == nid or abs(c[2] - age) > 1:
                continue
            d = sum(((c[3][i] - m[i]) / sd[i] - z[i]) ** 2 for i in range(len(f))) ** 0.5 + 0.5 * abs(c[2] - age)
            best.append((d, c))
        best.sort(key=lambda t: t[0])
        pick, used = [], set()
        for d, c in best:  # each comp player once (his closest season)
            if c[0] not in used:
                used.add(c[0])
                pick.append((d, c))
                if len(pick) == COMP_N:
                    break
        if len(pick) < COMP_N:
            continue
        rows = []
        for d, c in pick:
            names[c[0]] = (bio.get(c[0]) or {}).get("name") or str(c[0])
            rows.append([c[0], c[1], c[2], c[4], c[5], c[6], c[7] or "", round(d, 2)])
        by_id[p["id"]] = {"age": age, "pts": round(x["pts"] / x["gp"], 3), "gp": x["gp"], "c": rows}
        n_players += 1
    # goalies: save % and wins per game (relative to the league's goalies with min_gp+ GP that season) and workload
    # (games over the most any goalie played that season); outcome = save % above the league's that season (so a
    # league-wide drop in save % isn't read as the goalie declining), in the next two seasons
    gt = defaultdict(lambda: {"gp": 0, "w": 0, "ga": 0, "sa": 0, "mx": 0})
    for by in gk_all.values():
        for s, x in by.items():
            if x.get("gp", 0) >= min_gp and x.get("sa"):
                t = gt[s]
                for k in ("gp", "w", "ga", "sa"):
                    t[k] += x[k]
                t["mx"] = max(t["mx"], x["gp"])
    glg = {s: {"sv": 1 - t["ga"] / t["sa"], "w": t["w"] / t["gp"], "mx": t["mx"]} for s, t in gt.items() if t["gp"] and t["sa"]}

    def gfeats(x, s):
        L = glg.get(s)
        if not L or not x.get("sa") or not x.get("gp"):
            return None
        return [(1 - x["ga"] / x["sa"]) / L["sv"], x["w"] / x["gp"] / L["w"] if L["w"] else 0, x["gp"] / L["mx"]]

    def gout(by, s):
        if s > base:
            return None
        y = by.get(s)
        return round(1 - y["ga"] / y["sa"] - glg[s]["sv"], 4) if y and y.get("gp", 0) >= min_gp and y.get("sa") and s in glg else -1

    gc = []
    for pid, by in gk_all.items():
        b = bio.get(pid) or {}
        if not b.get("dob"):
            continue
        for s, x in by.items():
            if x.get("gp", 0) < min_gp or s + 10001 > base:
                continue
            f = gfeats(x, s)
            if f:
                gc.append((pid, s, years_old(b["dob"], f"{s // 10000}-12-31"), f, round(1 - x["ga"] / x["sa"] - glg[s]["sv"], 4),
                           gout(by, s + 10001), gout(by, s + 20002), x.get("team")))
    ng = len(gc) or 1
    gm = [sum(c[3][i] for c in gc) / ng for i in range(3)]
    gsd = [max(1e-9, (sum((c[3][i] - gm[i]) ** 2 for c in gc) / ng) ** 0.5) for i in range(3)]
    n_goalies = 0
    for p in players.values():
        nid = p.get("nhl")
        if p.get("kind") != "G" or not nid or nid not in gk_all:
            continue
        x, b = gk_all[nid].get(base), bio.get(nid) or {}
        if not x or x.get("gp", 0) < min_gp or not b.get("dob"):
            continue
        f, age = gfeats(x, base), years_old(b["dob"], f"{base // 10000}-12-31")
        if not f:
            continue
        z = [(f[i] - gm[i]) / gsd[i] for i in range(3)]
        best = sorted(((sum(((c[3][i] - gm[i]) / gsd[i] - z[i]) ** 2 for i in range(3)) ** 0.5 + 0.5 * abs(c[2] - age), c)
                       for c in gc if c[0] != nid and abs(c[2] - age) <= 1), key=lambda t: t[0])
        pick, used = [], set()
        for d, c in best:
            if c[0] not in used:
                used.add(c[0])
                pick.append((d, c))
                if len(pick) == COMP_N:
                    break
        if len(pick) < COMP_N:
            continue
        for d, c in pick:
            names[c[0]] = (bio.get(c[0]) or {}).get("name") or str(c[0])
        by_id[p["id"]] = {"g": 1, "age": age, "sv": round(1 - x["ga"] / x["sa"], 3), "svr": round(1 - x["ga"] / x["sa"] - glg[base]["sv"], 4), "gp": x["gp"],
                          "c": [[c[0], c[1], c[2], c[4], c[5], c[6], c[7] or "", round(d, 2)] for d, c in pick]}
        n_goalies += 1
    doc = {"built": dt.datetime.now().strftime("%Y-%m-%dT%H:%M"), "base": base, "seasons": seasons, "minGP": min_gp, "n": COMP_N,
           "fields": ["nhl", "season", "age", "pts", "next", "next2", "team", "dist"], "names": {str(k): v for k, v in names.items()}, "by": by_id}
    with open(os.path.join(OUT, "comps.js"), "w", encoding="utf-8") as f:
        f.write("/* generated by tools/build_data.py - do not edit */\nwindow.DP=window.DP||{};DP.comps=" + json.dumps(doc, separators=(",", ":"), ensure_ascii=False) + ";\n")
    log(f"Historical comps: {n_players} skaters and {n_goalies} goalies, {sum(len(c) for c in cand.values())} skater / {len(gc)} goalie candidate seasons")


def write_calendars(weeks, h2h):
    """Per-team iCalendar feeds (data/cal/<team>.ics): every lineup lock with the opponent, the trade deadline and the league's own
    dates (`dates` in config/league.json), plus a league feed."""
    folder = os.path.join(OUT, "cal")
    os.makedirs(folder, exist_ok=True)
    site = CFG.get("alerts", {}).get("siteUrl", "")
    hours = CFG.get("alerts", {}).get("lockReminderHours", 3)
    stamp = f"{_y0}0701T000000Z"  # fixed so the feeds only change when the schedule does
    name = dict(GMS)

    def utc(iso):
        return dt.datetime.fromisoformat(iso).astimezone(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")

    def esc(t):
        return t.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")

    def fold(line):  # RFC 5545: lines over 75 octets are folded
        out, b = [], line.encode("utf-8")
        while len(b) > 74:
            cut = 74
            while (b[cut] & 0xC0) == 0x80:
                cut -= 1
            out.append(b[:cut].decode("utf-8"))
            b = b" " + b[cut:]
        out.append(b.decode("utf-8"))
        return "\r\n".join(out)

    def cal(code):
        title = f"Dynasty Puck: {name[code]}" if code else "Dynasty Puck: lineup locks"
        L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Dynasty Puck HQ//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
             f"X-WR-CALNAME:{esc(title)}", "X-WR-TIMEZONE:America/New_York", "REFRESH-INTERVAL;VALUE=DURATION:PT12H",
             "X-PUBLISHED-TTL:PT12H"]
        for w in weeks:
            if not w.get("lock"):
                continue
            opp = None
            if code and not w["po"]:
                for g in h2h:
                    if g[0] == w["n"] and code in (g[1], g[2]):
                        opp = g[2] if g[1] == code else g[1]
            label = f"Playoffs round {w['po']}" if w["po"] else f"Week {w['n']}"
            summary = f"Lineup lock: {label}" + (f" vs {name[opp]}" if opp else "")
            link = f"{site}#/team/{code}" if code else f"{site}#/preview"
            desc = (f"{label} ({w['start']} to {w['end']}) locks now. Set your Fantrax lineup before puck drop. "
                    f"Lineup check and matchup preview: {link}")
            start = utc(w["lock"])
            end = (dt.datetime.fromisoformat(w["lock"]).astimezone(dt.timezone.utc) + dt.timedelta(minutes=15)).strftime("%Y%m%dT%H%M%SZ")
            L += ["BEGIN:VEVENT", f"UID:dp-{SEASON_ID}-{team_slug(code) if code else 'league'}-w{w['n']}@dynastypuck", f"DTSTAMP:{stamp}",
                  f"DTSTART:{start}", f"DTEND:{end}", f"SUMMARY:{esc(summary)}", f"DESCRIPTION:{esc(desc)}", f"URL:{link}",
                  "BEGIN:VALARM", "ACTION:DISPLAY", f"DESCRIPTION:{esc(summary)}", f"TRIGGER:-PT{hours}H", "END:VALARM",
                  "END:VEVENT"]
        dl = (CFG.get("hometownDiscount") or {}).get("tradeDeadline")
        if dl:
            t0 = dt.datetime.fromisoformat(dl).astimezone(dt.timezone.utc)
            s_ = "Dynasty Puck trade deadline (11:59 PM ET)"
            L += ["BEGIN:VEVENT", f"UID:dp-{SEASON_ID}-{team_slug(code) if code else 'league'}-deadline@dynastypuck", f"DTSTAMP:{stamp}",
                  f"DTSTART:{t0.strftime('%Y%m%dT%H%M%SZ')}", f"DTEND:{(t0 + dt.timedelta(minutes=1)).strftime('%Y%m%dT%H%M%SZ')}",
                  f"SUMMARY:{esc(s_)}", f"DESCRIPTION:{esc('Last chance to trade this season. Players you hold from now until they become free agents get the 10% hometown discount at the auction. Trade tools: ' + site + '#/finder')}",
                  "BEGIN:VALARM", "ACTION:DISPLAY", f"DESCRIPTION:{esc(s_)}", "TRIGGER:-P1D", "END:VALARM", "END:VEVENT"]
        L += league_notes.events(LEAGUE_NOTES.get("dates", []), f"dp-{SEASON_ID}-{team_slug(code) if code else 'league'}", stamp, site, esc)
        L.append("END:VCALENDAR")
        return "\r\n".join(fold(x) for x in L) + "\r\n"

    for code, _ in GMS:
        with open(os.path.join(folder, team_slug(code) + ".ics"), "w", encoding="utf-8", newline="") as f:
            f.write(cal(code))
    with open(os.path.join(folder, "league.ics"), "w", encoding="utf-8", newline="") as f:
        f.write(cal(None))
    log(f"wrote data/cal/*.ics ({len(GMS)} team feeds + league feed)")


def fx_week_scores(h2h):
    """Fantrax's official category score for every finished week's matchups ({week: {team: [W, L, T]}}), from the
    standings filed after each week (tools/fantrax_api.py week_scores). A week is kept only when both sides of every
    matchup on the schedule mirror each other (one's wins are the other's losses)."""
    sc = FX.week_scores(FX._load(FX.WEEKS, {}))
    for k, v in FX._load(FX.MATCHUPS, {}).items():  # weeks the standings can't score (fill_weeks): Fantrax's matchup scores
        sc.setdefault(int(k), v["sc"])
    out = {}
    for n, d in sc.items():
        games = [g for g in h2h if g[0] == n]
        if games and all(g[1] in d and g[2] in d and d[g[1]][0] == d[g[2]][1] and d[g[1]][1] == d[g[2]][0]
                         and d[g[1]][2] == d[g[2]][2] for g in games):
            out[str(n)] = d
    log(f"Fantrax weekly scores: {len(out)} weeks ({', '.join(sorted(out, key=int)) or 'none'})")
    return out


def rules_from_config():
    C = CFG
    g, e, x, r = C.get("graduation", {}), C.get("elc", {}), C.get("elcExpiry", {}), C.get("rfa", {})
    ia_cfg = C.get("initialAuctionRfa", {})
    formula = ia_cfg.get("formula") or {"base": [1, 1, 2, 3, 4, 5], "mult": [1, 1.5, 1.5, 1.5, 1.75, 1.75]}
    sheet27 = ia_cfg.get("sheet2027Tab") or formula
    htd = C.get("hometownDiscount", {})
    return {
        "goalieMinGP": C.get("goalieMinGP", 2), "goalieMinCats": C.get("goalieMinCats", ["GAA", "SV%"]),
        "goalieMinNote": C.get("goalieMinNote", ""),
        "deadCapPct": C.get("deadCapPct", 0.5),
        "deadCapContracts": C.get("deadCapContracts", ["BID", "ELC1", "RFA1"]),
        "irSlots": C.get("irSlots", 3), "irCapExempt": C.get("irCapExempt", True),
        "minorsCapExempt": C.get("minorsCapExempt", True),
        "gradSkater": g.get("skaterGP", 84), "gradGoalie": g.get("goalieGP", 42), "gradNote": C.get("gradNote", ""),
        "elcSalary": e.get("salary", 1.5), "elcYears": e.get("years", 2), "elcNote": e.get("note", ""),
        "minSalary": C.get("minSalary", 1.0), "lineup": C.get("lineup", {"F": 12, "D": 6, "G": 2, "bench": 3}),
        "ext2027": sheet27, "ext2026": formula, "initFormula": formula,
        "htdPct": htd.get("pct", 0.10), "tradeDeadline": htd.get("tradeDeadline"), "htdFreeAgency": htd.get("freeAgency"),
        "elcMenu": x.get("options", {"2": 2.5, "3": 4.0, "4": 5.5, "5": 7.0, "6": 9.0}), "elcExt": x.get("extension1yr", 1.75),
        "rfaPrem": r.get("premium", [1, 1.5, 1.5, 1.5, 1.75, 1.75]), "rfaAge": r.get("ageLimit", 27),
        "bands": {str(k): {"cap": v.get("cap"), "bands": v["bands"]} for k, v in BAND_SETS.items()},
    }


def split_career(plist):
    """Career lines before 2023-24 go to data/career.js (DP.careerOld, by player id), loaded when a page shows a whole
    career (player pages and the popup, Breakout's ahead-of-the-curve table, the JSON export). The value model reads only
    2023-24 on (E.nhle) and the last two seasons (E.nhleBlend, E.goalieForm), and the old lines were almost half of
    league.js. Changes plist in place; returns {id: [old lines]}."""
    keep_from = min(20232024, SEASON_ID - 30003)
    old = {}
    for o in plist:
        car = o.get("car")
        if not car:
            continue
        early = [s for s in car if s[0] < keep_from]
        if not early:
            continue
        old[o["id"]] = early
        rest = [s for s in car if s[0] >= keep_from]
        if rest:
            o["car"] = rest
        else:
            del o["car"]
    return old


def write_career(old):
    with open(os.path.join(OUT, "career.js"), "w", encoding="utf-8") as f:
        f.write("/* generated by tools/build_data.py - do not edit. Career lines before 2023-24 (see split_career) */\n"
                "window.DP=window.DP||{};\nDP.careerOld=")
        json.dump(old, f, separators=(",", ":"), ensure_ascii=False)
        f.write(";\n")
    log(f"wrote data/career.js ({os.path.getsize(os.path.join(OUT, 'career.js')) / 1e6:.2f} MB, {len(old)} players)")


def auction_records(src=None, out=None):
    """Finished auctions the site keeps: raw/auctions/<anything>.json, the record the auction room's Results page downloads
    (A.record in assets/js/auction-core.js) -> data/auctions/<year>.js, read by #/auction-recap?year=<year>. Returns the
    list for DP.league.auctions, newest first. A file that isn't a record is named in the build's output and left out;
    two records of one year: the one saved with more bids in it (the later one)"""
    src, out = src or os.path.join(ROOT, "raw", "auctions"), out or os.path.join(OUT, "auctions")
    best = {}
    for f in sorted(os.listdir(src)) if os.path.isdir(src) else []:
        if not f.endswith(".json"):
            continue
        try:
            with open(os.path.join(src, f), encoding="utf-8") as h:
                d = json.load(h)
            v, year = d["view"], str(d["year"])
            if d["kind"] != "dynasty-puck-auction" or not re.fullmatch(r"20\d\d", year) or v["status"] != "done" or v["settings"].get("test"):
                raise ValueError("not the record of a finished auction")
            sales = [x for x in v["done"] if not x.get("ret") and not x.get("void")]
            row = {"y": int(year), "name": str(v["settings"]["name"])[:80], "n": len(sales), "a": sum(x["pay"] for x in sales)}
        except (ValueError, KeyError, TypeError, AttributeError) as e:
            print(f"raw/auctions/{f}: left out ({e})")
            continue
        if year not in best or v.get("seq", 0) > best[year][1]["view"].get("seq", 0):
            best[year] = (row, d)
    for year, (row, d) in best.items():
        os.makedirs(out, exist_ok=True)
        with open(os.path.join(out, year + ".js"), "w", encoding="utf-8") as h:
            h.write("window.DP=window.DP||{};(DP.auctionRec=DP.auctionRec||{})[\"" + year + "\"]=")
            h.write(json.dumps(d, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/"))
            h.write(";\n")
    return [best[y][0] for y in sorted(best, reverse=True)]


def auction_meta(sheet):
    """What the price model and the notes need about the auction, each only when there is something to say:
    lastAuction: the price line fitted to the newest auction before this season's, from that season's book
    (tools/season_book.js "auction"), for a season with too few sales on file to fit one;
    fewSales: [this auction's contracts on the sheet, the fewest a summer should have]."""
    out, d = {}, os.path.join(ROOT, "raw", "seasons")
    for f in sorted(os.listdir(d) if os.path.isdir(d) else [], reverse=True):
        if re.fullmatch(r"\d{4}-\d\d\.json", f) and f[:-5] < SEASON_LABEL:
            try:
                with open(os.path.join(d, f), encoding="utf-8") as fh:
                    a = json.load(fh).get("auction")
            except (OSError, ValueError, AttributeError):
                a = None
            if a:
                out["lastAuction"] = a
                break
    n = len(auction_deals(sheet))
    if n < MIN_SALES and not FX.LEAGUE_SERVER:
        out["fewSales"] = [n, MIN_SALES]
        log(f"  ! contract sheet: only {n} contracts won at the {_y0} auction are on it (a normal summer has {MIN_SALES} or more)")
    return out


def write_league(players, weeks, h2h, sched, tstr, sheet, act27, beta_cor, league, opp=None):
    plist = []
    for p in sorted(players.values(), key=lambda p: (p["gm"] is None, -(p["fxp"][0] or 0), p["n"])):
        o = {k: p[k] for k in ("id", "n", "t", "pos", "gm", "ct", "sal", "fxage", "s25", "p26", "fx", "fxp", "cgp") if k in p}
        for k in ("nhl", "fd", "wv", "rk", "dob", "sh", "ht", "wt", "nat", "hs", "nt", "slug", "dr", "car", "h", "tkc",
                  "c", "act27", "cgps", "dep", "inj", "fs", "fxnew", "ytd", "sa", "pre", "av", "mis", "al", "ig", "l14", "ice", "i14", "adp", "svFill", "nros"):
            if p.get(k) not in (None, 0, [], ""):
                o[k] = p[k]
        # a worked-out availability of 0 (sent down with no recent games, or no NHL team) is kept: without it the engine
        # falls back to projected GP / 84 (Cole Beaudoin and Zach Dean, sent down after 4 and 3 games, were getting 3-5%
        # of their team's games a week; fourth data audit, 2026-12-18)
        if p.get("av") == 0:
            o["av"] = 0
        o["s25"] = [round(x, 3) for x in o["s25"]]
        o["p26"] = [round(x, 3) for x in o["p26"]]
        plist.append(o)
    career_old = split_career(plist)
    meta = {
        "built": dt.datetime.now().isoformat(timespec="minutes"), "season": SEASON_LABEL, "seasonId": SEASON_ID,
        "cap": CAP, "capByYear": CAP_BY_YEAR, "years": YEARS, "nhlGames": NHL_GAMES,
        "capNote": CFG.get("capNote", ""), "nrosDate": NROS.get("date"), "alerts": CFG.get("alerts", {}), "auctionRoom": CFG.get("auctionRoom", "link"), "draftRoom": CFG.get("draftRoom", "link"), "live": {"url": (CFG.get("live") or {}).get("url") or ""},
        "gms": [dict({"code": t["code"], "name": t["name"]}, **{k: t[k] for k in ("color", "abbr") if t.get(k)}, **({"badge": t["badge"]} if league_notes.badge(t.get("badge")) else {})) for t in CFG["teams"]],
        "weeks": weeks, "h2h": h2h,
        "playoffs": dict(CFG.get("playoffs", {}), source="config/league.json (Fantrax schedule pasted by the commissioner 2026-09-25)"),
        "rules": rules_from_config(),
        **LEAGUE_NOTES,   # notice, ruleChanges, dates, auctionLayout, setNotes: each only when there is one (tools/league_notes.py)
        # the seasons before this one that are on file (tools/season_book.js): the Record Book's "Past seasons"
        "past": sorted(f[:-5] for f in (os.listdir(os.path.join(ROOT, "raw", "seasons")) if os.path.isdir(os.path.join(ROOT, "raw", "seasons")) else [])
                       if re.fullmatch(r"\d{4}-\d\d\.json", f) and f[:-5] < SEASON_LABEL),
        **auction_meta(sheet),
        **({"draftNotes": DRAFT_NOTES} if DRAFT_NOTES else {}),
        "corModel": [round(b, 4) for b in beta_cor], "corR2": COR_FIT.get("r2"),
        "sources": [
            {"name": f"Fantrax exports ({sy(-1)} official, {SEASON_LABEL} projected)", "file": f"{RAW_NAME}/*.csv"},
            {"name": "Fantrax league API (rosters, contracts, salaries, lineup slots, picks, standings), synced nightly and live in the app",
             "url": "https://www.fantrax.com/fxea/general/getTeamRosters?leagueId=" + CFG.get("fantraxLeagueId", "")},
            {"name": SHEET_NAME, "file": f"{RAW_NAME}/{SHEET_NAME}"},
            {"name": "Fantrax H2H schedule", "file": f"{RAW_NAME}/h2h_schedule_fantrax.txt"},
            {"name": f"NHL stats API (bulk season reports {sy(-4)} to {sy(-1)})", "url": "https://api.nhle.com/stats/rest/en/"},
            {"name": "NHL web API (player landing, club schedules, rosters, prospects, draft)", "url": "https://api-web.nhle.com/v1/"},
            {"name": "NHL stats API per-game team reports (opponent factors for weekly projections)", "url": "https://api.nhle.com/stats/rest/en/team/realtime?isGame=true"},
        ],
    }
    offseason = {"act27": act27}
    # Safety net: never publish a build whose this-season NHL stats suddenly cover far fewer players than the last one
    # (on 2026-11-19 the NHL stats API started capping every response at 100 rows and a build went out with 177 of
    # ~860). Same season only; DP_ALLOW_SHRINK=1 overrides. The workflow then fails and the site keeps its last build.
    old_path, n_ytd = os.path.join(OUT, "league.js"), sum(1 for o in plist if o.get("ytd"))
    if os.path.exists(old_path) and not os.environ.get("DP_ALLOW_SHRINK"):
        with open(old_path, encoding="utf-8") as f:
            prev_txt = f.read()
        prev = prev_txt.count('"ytd":')
        if f'"seasonId":{SEASON_ID}' in prev_txt and prev >= 200 and n_ytd < 0.6 * prev:
            raise SystemExit(f"! stopped before writing data/league.js: this season's NHL stats cover {n_ytd} players, "
                             f"the last build had {prev}. An NHL API response is probably incomplete. "
                             f"Set DP_ALLOW_SHRINK=1 to publish anyway.")
    with open(os.path.join(OUT, "league.js"), "w", encoding="utf-8") as f:
        f.write("/* generated by tools/build_data.py - do not edit */\nwindow.DP=window.DP||{};\n")
        f.write("DP.meta=")
        json.dump(meta, f, separators=(",", ":"), ensure_ascii=False)
        f.write(";\nDP.nhl=")
        json.dump(dict({"sched": sched, "str": tstr}, **({"opp": opp} if opp else {})), f, separators=(",", ":"))
        f.write(";\nDP.offseason=")
        json.dump(offseason, f, separators=(",", ":"), ensure_ascii=False, default=str)
        f.write(";\nDP.league=")
        json.dump(league, f, separators=(",", ":"), ensure_ascii=False)
        f.write(";\nDP.players=")
        json.dump(plist, f, separators=(",", ":"), ensure_ascii=False)
        f.write(";\n")
    log(f"wrote data/league.js ({os.path.getsize(os.path.join(OUT, 'league.js')) / 1e6:.2f} MB, {len(plist)} players)")
    write_career(career_old)


if __name__ == "__main__":
    if "-h" in sys.argv or "--help" in sys.argv:   # (it used to start a build)
        print(__doc__.strip()); sys.exit(0)
    odd = [x for x in sys.argv[1:] if x not in ("--refresh", "--no-fantrax")]
    if odd:
        sys.exit("Not started: there is no option %s. The ones there are: --refresh, --no-fantrax" % " ".join(odd))
    main()
