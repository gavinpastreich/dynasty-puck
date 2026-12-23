#!/usr/bin/env python3
"""Injury report + depth notes (lines, PP units, goalie tandems) for all 32 NHL teams from Daily Faceoff's public
line-combination pages (__NEXT_DATA__ JSON). Writes tools/research/injuries.json and tools/research/depth.json.

Re-run any time during the season: python tools/research/scrape_dfo.py  (pages cached ~12h in tools/cache/web)
"""
import datetime as dt
import json
import os
import re
import sys
import unicodedata

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch_web import fetch  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = "https://www.dailyfaceoff.com/teams/{}/line-combinations"
ABBR_FIX = {"UTAH": "UTA", "UTM": "UTA", "LA": "LAK", "NJ": "NJD", "SJ": "SJS", "TB": "TBL", "VEG": "VGK", "MON": "MTL", "WAS": "WSH", "CLB": "CBJ", "CAL": "CGY", "NAS": "NSH", "WIN": "WPG"}


def page(slug):
    h = fetch(BASE.format(slug), max_age_days=0.5)
    m = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', h, re.S)
    return json.loads(m.group(1))["props"]["pageProps"]


FOLD = str.maketrans({"ø": "o", "Ø": "O", "æ": "ae", "Æ": "AE", "ł": "l", "Ł": "L", "đ": "d", "Đ": "D", "ð": "d", "þ": "th", "ß": "ss", "œ": "oe"})


def fold(s):
    """Plain letters for comparing names: 'Šmits' -> 'Smits', 'Mølgaard' -> 'Molgaard'."""
    return unicodedata.normalize("NFKD", str(s or "").translate(FOLD)).encode("ascii", "ignore").decode()


def injury_text(details, name):
    """'Pettersson (upper-body) left ...' -> 'upper-body'. A bare position marker such as '(F)' is not an injury, and
    accents don't count ('Šmits (upper-body)' for Alberts Smits)."""
    last = fold(name).split()[-1]
    m = re.match(r"\s*" + re.escape(last) + r"\s*\(([^)]+)\)", fold(details))
    if not m or re.fullmatch(r"\s*[FDGCLRW]{1,2}\s*", m.group(1)):
        return ""
    # the text as written (the fold only lined up the name)
    m2 = re.search(r"\(([^)]+)\)", details or "")
    return m2.group(1) if m2 else m.group(1)


STALE_DAYS = 150
SEV = {"OUT": 4, "IR": 4, "Injured reserve": 4, "DTD": 2, "Game-time decision": 1}


def expected_return(details):
    d = (details or "").lower()
    # "Season": 'season-ending', 'Season Ending Injury Reserve', 'out for the season', 'miss the remainder of the 2026-27
    # season' (not 'avoided a season-ending injury'). "Months": a number of months ('6-8 months', 'two to three
    # months', 'several months'), 'at least a month' or month-to-month; a bare 'month' ('before the end of the month',
    # 'out for a month ... back in two weeks') is no estimate. (Fifth data audit, 2026-12-18: Shesterkin's and
    # Palmieri's season-ending listings read as no estimate / "Months", MacKinnon's and Bichsel's few-week absences as
    # "Months".)
    for pat, label in [(r"out for the season|(?<!avoided a )(?<!avoids a )(?<!not )(?<!n't )season[- ]ending|(miss|out for|sidelined for|done for)\b[^.]{0,40}\b(rest|remainder) of the (\d{4}-\d{2,4} )?(regular )?season", "Season"),
                       (r"not expected to be ready for .*opener|miss the season opener|miss the start of the (regular )?season", "Misses opener"),
                       (r"week-to-week", "Week-to-week"), (r"day-to-day", "Day-to-day"),
                       (r"\b(\d+|two|three|four|five|six|seven|eight|nine|several|few|multiple|couple of|couple)(\s*(-|–|to|or)\s*(\d+|two|three|four|five|six|seven|eight|nine))?[\s-]+months\b|month-to-month|at least (a|one) month", "Months"),
                       (r"(will not|won't|not expected to) participate in .*camp|will not be at training camp", "Not in camp"),
                       (r"will skate in .*training camp|participate in training camp", "In camp"),
                       (r"full participant|returned to (full )?practice|back at practice", "Practicing")]:
        if re.search(pat, d):
            return label
    return ""


def main():
    first = page("edmonton-oilers")
    # the team list: "sortedTeams" until Dec 2026, "nhlTeams" since (both are [{slug, name}, ...])
    teams = first.get("nhlTeams") or first.get("sortedTeams") or []
    if len(teams) < 30:
        raise SystemExit("Daily Faceoff's team list is missing or short (%d teams); page keys: %s" % (len(teams), ", ".join(sorted(first))[:300]))
    injuries, depth = [], {}
    # last night's charts: a player who drops out of the lines onto injured reserve keeps the F / D he had there
    try:
        old = json.load(open(os.path.join(HERE, "depth.json"), encoding="utf-8")).get("teams") or {}
        hurt = json.load(open(os.path.join(HERE, "injuries.json"), encoding="utf-8")).get("items") or []
    except (OSError, ValueError):
        old, hurt = {}, []
    for t in teams:
        slug = t["slug"]
        try:
            pp = first if slug == "edmonton-oilers" else page(slug)
            c = pp["combinations"]
            if not c["players"]:
                raise ValueError("nobody on the page")
        except Exception as e:
            # the team as it was last night: without it every injured player of that team would be healthy until tomorrow
            was = [a for a, x in old.items() if x.get("url") == BASE.format(slug)]
            print("  ! failed", slug, repr(e)[:120], "- kept as last read" if was else "")
            for a in was:
                depth[a] = old[a]
                injuries.extend(x for x in hurt if x.get("team") == a)
            continue
        abbr = ABBR_FIX.get(c.get("teamAbbreviation"), c.get("teamAbbreviation"))
        url = BASE.format(slug)
        groups = {}
        for p in c["players"]:
            groups.setdefault(p["groupIdentifier"], []).append(p)
        def names(g):
            return [p["name"] for p in groups.get(g, [])]
        pos = {}
        for g, k in (("f1", "F"), ("f2", "F"), ("f3", "F"), ("f4", "F"), ("d1", "D"), ("d2", "D"), ("d3", "D"), ("g", "G")):
            for nm in names(g):
                pos.setdefault(nm, k)
        # everyone else on the page (injured reserve, scratches): a goalie by his goalie stat lines, else the position
        # last night's chart had for him
        was = (old.get(abbr) or {}).get("pos") or {}
        for p in c["players"]:
            nm = p["name"]
            if nm not in pos:
                if "goalieWins" in (p.get("season") or {}) or "goalieWins" in (p.get("last5") or {}):
                    pos[nm] = "G"
                elif was.get(nm):
                    pos[nm] = was[nm]
        depth[abbr] = {"team": c.get("teamName"), "updated": (c.get("updatedAt") or "")[:10], "source": c.get("sourceName"),
                       "url": url, "pp1": names("pp1"), "pp2": names("pp2"), "pk1": names("pk1"), "pk2": names("pk2"),
                       "f1": names("f1"), "f2": names("f2"), "f3": names("f3"), "f4": names("f4"),
                       "d1": names("d1"), "d2": names("d2"), "d3": names("d3"), "goalies": names("g"),
                       # F / D / G of each name in the lines and the goalies (and of injured players, carried from the
                       # night before): the build tells two players with one name on one club apart by it (Vancouver's
                       # Elias Pettersson, F, and "Elias Nils" Pettersson, D)
                       "pos": pos}
        seen = {}
        for p in c["players"]:
            st = p.get("injuryStatus")
            onIR = p.get("groupIdentifier") in ("ir",) or p.get("categoryName") == "Off Ice"
            if not st and not onIR and not p.get("gameTimeDecision"):
                continue
            news = p.get("latestNews") or {}
            det = news.get("details") or ""
            inj = injury_text(det, p["name"])
            related = bool(inj) or bool(re.search(r"injur|surgery|week|day-to-day|practice|skate|camp|miss", det, re.I))
            ndate = (news.get("createdAt") or "")[:10]
            # a blurb over STALE_DAYS old can't date a return ("will miss three months" from last season): keep the
            # player listed, but without an expected return
            stale = bool(ndate) and (dt.date.today() - dt.date.fromisoformat(ndate)).days > STALE_DAYS
            status = (st.upper() if st and len(st) <= 3 else (st or ("Injured reserve" if onIR else "Game-time decision")).capitalize())
            rec = {"name": p["name"], "team": abbr, "pos": pos.get(p["name"], ""), "status": status, "injury": inj,
                   "ret": expected_return(det + " " + (news.get("fantasyDetails") or "")) if related and not stale else "",
                   "detail": det.strip() if related else "Listed on Daily Faceoff's injury list; latest news isn't about the absence.",
                   "date": ndate if related else (c.get("updatedAt") or "")[:10],
                   "source": "Daily Faceoff", "url": url, "holdout": inj.lower() in ("contract", "holdout")}
            prev = seen.get(p["name"])
            if not prev or SEV.get(rec["status"], 0) > SEV.get(prev["status"], 0):
                seen[p["name"]] = rec
        injuries.extend(seen.values())
    today = dt.date.today().isoformat()
    with open(os.path.join(HERE, "injuries.json"), "w", encoding="utf-8") as f:
        json.dump({"updated": today, "note": "Players listed injured / on injured reserve / game-time decisions on Daily Faceoff team pages, read nightly. Expected return is parsed from the latest news blurb when it says so.",
                   "items": sorted(injuries, key=lambda x: (x["team"], x["name"]))}, f, ensure_ascii=False, indent=1)
    with open(os.path.join(HERE, "depth.json"), "w", encoding="utf-8") as f:
        json.dump({"updated": today, "note": "Projected lines, power-play units and goalie tandems from Daily Faceoff team pages, read nightly (projected, subject to change).", "teams": depth}, f, ensure_ascii=False, indent=1)
    print(len(depth), "teams,", len(injuries), "injury entries")


if __name__ == "__main__":
    main()
