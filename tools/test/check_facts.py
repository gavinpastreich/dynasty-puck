"""An outside auditor's check: the league facts worked out from raw/ and config/ with this file's own code, next to what
the site says (tools/test/facts_site.js: its data files, engine and page functions, run in Node). Nothing here is shared
with tools/build_data.py, tools/scoreboard.py or assets/js/engine.js, so a rule read wrongly there shows up here.

  schedule    the matchups and weeks of the pasted Fantrax schedule, the lock times
  standings   every team's record, place, win %, games back and division
  weeks       each finished week: the 15 category totals from the NHL game logs of the locked lineups, every matchup's
              score by the league's rules, Fantrax's official score (the change in its standings), records after the week
  streaks     runs of won and lost weeks and categories, head-to-head (all-play), the record book's team, day and player bests
  rosters     every player's owner, slot, contract type, salary, waivers; his contract years from the contract sheet
  cap         payroll, IR and Minors relief, dead cap, traded cap and space, every team and season on the sheet
  career      career NHL games and who has graduated
  picks       who owns every draft pick
  moves       every trade, pickup and drop with its date
  games       every line of every player's game log; point and goal streaks, droughts, goalies' quality starts; the best team days
  totals      season-to-date and last-14-days numbers of every player from the game logs; the category leaders
  pages       only with --pages: Standings, Weekly Report, Contracts & Cap, Draft Picks, Trade History, Players, Rivalries,
              Live Scoreboard and the 14 team pages, read as drawn

    python3 tools/test/check_facts.py              (a few seconds, no network; exit 1 when the site says something else)
    python3 tools/test/check_facts.py --pages      the pages instead, as drawn in a browser (needs Playwright, about a minute)
    python3 tools/test/check_facts.py cap picks    only these parts; --all prints every mismatch, not the first few

A line with ✗ is a fact the site shows differently. A line with ! is something odd in the raw files themselves (two
sources that disagree, a day missing): worth a look, never a failure.
"""
import bisect
import csv
import datetime as dt
import difflib
import glob
import json
import os
import re
import subprocess
import sys
import unicodedata
import warnings
from collections import Counter, defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools"))
from team_names import league_files, old_names  # noqa: E402
ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
SHOW = 10**6 if "--all" in sys.argv else 12


def load(path, default=None):
    if not os.path.exists(path):
        if default is not None:
            return default
        raise SystemExit(f"✗ {os.path.relpath(path, ROOT)} is missing")
    with open(path, encoding="utf-8") as f:
        return json.load(f)


CFG = load(os.path.join(ROOT, "config", "league.json"))
RAW = os.path.join(ROOT, *CFG["rawFolder"].split("/"))
raw = lambda *p: os.path.join(RAW, *p)  # noqa: E731
Y0 = int(CFG["season"][:4])
YEARS = [f"{Y0 + k}-{(Y0 + k + 1) % 100:02d}" for k in range(7)]
for _a, _b in zip(YEARS, YEARS[1:]):   # a season the settings don't have yet (the last ones, from each summer on): the cap stays as it was
    CFG["capByYear"].setdefault(_b, CFG["capByYear"][_a])
TEAMS = [t["code"] for t in CFG["teams"]]
NAME = {t["code"]: t["name"] for t in CFG["teams"]}
CODE = {**{t["name"]: t["code"] for t in CFG["teams"]}, **{t["code"]: t["code"] for t in CFG["teams"]}, **old_names(CFG, RAW)}
CATS = ["PtD", "G", "A", "GA2", "PIM", "SOG", "STP", "Hit", "Blk", "Tk", "Cor", "W", "GAA", "SV", "SHO"]   # (low wins: GAA)
LABEL = {"GAA": "GAA", "SV%": "SV", "SV": "SV", "W": "W", "SHO": "SHO"}
SNAP = load(raw("fantrax", "snapshot.json"))
MOVES = load(raw("fantrax", "moves.json"), [])
# ... and what was traded in the seasons before: a pick keeps its owner, a trade stays in the history
TRADED = [e for f in sorted(glob.glob(os.path.join(ROOT, "raw", "20??-??", "fantrax", "moves.json"))) if f.split(os.sep)[-3] < CFG["season"]
          for e in load(f) if e["type"] in ("move", "pick", "cap")] + MOVES


# ------------------------------------------------------------------------------------------------- the report
class Part:
    def __init__(self, key, what):
        self.key, self.what, self.n, self.bad, self.odd = key, what, 0, [], []

    def same(self, site, mine, msg, tol=1e-6):
        """One fact: the site's value and the one worked out here."""
        self.n += 1
        if isinstance(site, (int, float)) and isinstance(mine, (int, float)) and not isinstance(site, bool):
            ok = abs(site - mine) <= tol
        else:
            ok = site == mine
        if not ok:
            self.bad.append(f"{msg}: the site says {show(site)}, the raw files {show(mine)}")
        return ok

    def note(self, msg):
        self.odd.append(msg)


def show(v):
    if isinstance(v, float):
        return f"{v:.4f}".rstrip("0").rstrip(".")
    if isinstance(v, (list, tuple)):
        return "[" + ", ".join(show(x) for x in v) + "]"
    return "nothing" if v is None else str(v)


PARTS = []


def part(key, what):
    def deco(fn):
        PARTS.append((key, what, fn))
        return fn
    return deco


# ------------------------------------------------------------------------------------------------- the raw files
def day(s):
    return dt.date.fromisoformat(s[:10])


def read_schedule():
    """The text the commissioner pasted: periods, their dates, who meets whom."""
    weeks, cur, last = [], None, 0
    for line in open(raw("h2h_schedule_fantrax.txt"), encoding="utf-8"):
        s = line.strip()
        a = re.match(r"Scoring Period (\d+)$", s)
        b = re.match(r"Playoffs - Round (\d+)", s)
        if a:
            last = int(a[1])
        if a or b:
            cur = {"n": last if a else last + int(b[1]), "po": 0 if a else int(b[1]), "games": []}
            weeks.append(cur)
        elif cur and s.startswith("(") and " - " in s and "start" not in cur:
            ends = [dt.datetime.strptime(x.strip(), "%a %b %d, %Y").date().isoformat() for x in s.strip("()").split(" - ")]
            cur["start"], cur["end"] = ends
        elif cur and " vs " in s and not cur["po"]:
            cur["games"].append(tuple(CODE.get(x.strip(), x.strip()) for x in s.split(" vs ")))
    return weeks


def read_days(folder):
    return {os.path.basename(f)[:10]: load(f) for f in sorted(glob.glob(raw(folder, "????-??-??.json")))}


WEEKS = read_schedule()
LOGS = read_days("gamelog")      # {day: {"s": {NHL id: [team, opp, home, g, a, pim, sog, stp, hit, blk, tk, sat, pp, sh, toi]}, "g": {...}}}
CORS = read_days("cor")          # {day: {game: {"pl": {NHL id: attempts for less against}}}}
DAYS = sorted(LOGS)
SITE = None


def csv_rows(name):
    with open(name, encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def fantrax_export(kind, k):
    want = f"{(Y0 + k) % 100:02d}{(Y0 + k + 1) % 100:02d}.csv"
    f = [x for x in sorted(os.listdir(RAW)) if x.startswith("Fantrax-Players") and kind in x and x.endswith(want)]
    return csv_rows(raw(f[0])) if f else []


def num(x):
    try:
        return float(str(x).replace(",", "").replace("$", "").replace("%", "") or 0)
    except ValueError:
        return 0.0


def plain(name):
    """Letters only, no accents: "Alexander Nylander-Smith Jr." -> ["alexander", "nylander", "smith"]
    (the contract sheet's "(F)" / "(D)" after two players of one name dropped)"""
    s = re.sub(r"\([A-Z]{1,2}\)\s*$", "", str(name)).translate(str.maketrans({"ø": "o", "Ø": "O", "æ": "ae", "ł": "l", "Ł": "L", "đ": "d", "ð": "d", "ß": "ss"}))
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower().replace("'", "").replace(".", "")
    return [w for w in re.split(r"[^a-z]+", s) if w and w not in ("jr", "sr", "ii", "iii")]


def names_agree(a, b):
    """The same person under two spellings: the same surname, and first names that start with the
    same letter (Matt / Matthew), or the same first name and nearly the same surname (Silaev / Silayev)."""
    a, b = plain(a), plain(b)
    if not a or not b:
        return False
    if a == b or "".join(a) == "".join(b) or (a[-1] == b[-1] and a[0][0] == b[0][0]):
        return True
    return a[0] == b[0] and difflib.SequenceMatcher(None, a[-1], b[-1]).ratio() > 0.8


def through():
    """The last NHL day in the site's season totals (its own "last 14 days" window ends there)."""
    f = SITE.get("form") or {}
    return f.get("to") or max([d for d in LOGS] or ["0000"])


def sums(nid, goalie, d0, d1):
    """One player's NHL numbers over a span of days, from the game logs and the counted Cor."""
    t = Counter()
    nid = str(nid)
    for d in DAYS[bisect.bisect_left(DAYS, d0):bisect.bisect_right(DAYS, d1)]:
        r = LOGS[d]["g" if goalie else "s"].get(nid)
        if not r:
            continue
        t["GP"] += 1
        if goalie:
            for k, v in zip(("GS", "W", "GA", "SA", "SHO", "TOI", "SVS"), r[3:10]):
                t[k] += v or 0
        else:
            for k, v in zip(("G", "A", "PIM", "SOG", "STP", "Hit", "Blk", "Tk"), r[3:11]):
                t[k] += v or 0
            got = [g["pl"][nid] for g in (CORS.get(d) or {}).values() if nid in g["pl"]]
            t["Cor"] += sum(got)
            t["est"] += not got   # (his game isn't counted yet: the site has an estimate for it)
    return t


def not_logged(d0, d1):
    """Days in a span with games but no stored game log (nothing to compare then)."""
    if not LOGS:
        return [d0]
    out, d = [], day(d0)
    while d <= day(d1):
        if d.isoformat() not in LOGS and CORS.get(d.isoformat()):
            out.append(d.isoformat())
        d += dt.timedelta(days=1)
    return out


# ------------------------------------------------------------------------------------------------- scoring, by the rules
MIN_GP = CFG.get("goalieMinGP", 2)
MIN_CATS = {LABEL[c] for c in CFG.get("goalieMinCats", ["GAA", "SV%"])}


def team_line(ids, d0, d1, bio):
    """A locked lineup's category totals over a week (ids: Fantrax ids; bio: {id: (NHL id, position)})."""
    t = Counter()
    for i in ids:
        nid, pos = bio.get(i, (None, None))
        if not nid:
            continue
        x = sums(nid, pos == "G", d0, d1)
        if pos == "D":
            t["PtD"] += x["G"] + x["A"]
        for k, v in x.items():
            t[("g" if pos == "G" else "s") + "GP" if k == "GP" else k] += v
    return t


def vector(t):
    v = {k: t[k] for k in ("PtD", "G", "A", "PIM", "SOG", "STP", "Hit", "Blk", "Tk", "Cor", "W", "SHO")}
    v["GA2"] = 2 * t["G"] + t["A"]
    v["GAA"] = t["GA"] * 60 / t["TOI"] if t["TOI"] else None
    v["SV"] = t["SVS"] / t["SA"] if t["SA"] else None
    v["gGP"] = t["gGP"]
    return v


def duel(x, y):
    """Category results from x's side: W, L, T, or B when both teams missed the goalie minimum (a loss for both)."""
    out = {}
    for c in CATS:
        fx, fy = x["gGP"] < MIN_GP, y["gGP"] < MIN_GP
        if c in MIN_CATS and (fx or fy):
            out[c] = "B" if fx and fy else "L" if fx else "W"
        elif x[c] is None or y[c] is None or abs(x[c] - y[c]) < 1e-9:
            out[c] = "T"
        else:
            out[c] = "W" if (x[c] < y[c]) == (c == "GAA") else "L"
    return out


FLIP = {"W": "L", "L": "W", "T": "T", "B": "B"}


def tally(r):
    n = Counter(r.values())
    return (n["W"], n["L"] + n["B"], n["T"])


def official():
    """Fantrax's own score of each week: the change in every team's standings, {week: {team: (W, L, T)}}. A week whose
    standings are missing comes from Fantrax's matchup scores when those are on file."""
    filed = {int(k): v["st"] for k, v in load(raw("fantrax", "standings_weeks.json"), {}).items()}
    direct = {int(k): v["sc"] for k, v in load(raw("fantrax", "matchup_weeks.json"), {}).items()}
    out = {}
    for w in WEEKS:
        n, now, before = w["n"], filed.get(w["n"]), filed.get(w["n"] - 1) if w["n"] > 1 else {t: [0, 0, 0] for t in TEAMS}
        if w["po"]:
            continue
        got = None
        if now and before:
            got = {t: tuple(now[t][k] - before[t][k] for k in range(3)) for t in TEAMS}
        elif n in direct:
            got = {t: tuple(direct[n][t]) for t in TEAMS if t in direct[n]}
        # each side's score is the other's turned round (when only one of them lost the goalie categories, or none)
        if got and len(got) == len(TEAMS) and all(min(v) >= 0 and sum(v) == len(CATS) for v in got.values()) and all(got[a][2] == got[b][2] for a, b in w["games"]):
            out[n] = got
    return out


def rebuild():
    """Every finished week from the lineups Fantrax locked and the NHL game logs."""
    bio = {p["id"].strip("*"): (p["nhl"], p["pos"]) for p in SITE["players"]}
    out = []
    for f in sorted(glob.glob(raw("weekly", "week_??.json"))):
        w = load(f)
        lines = {t: team_line([i.strip("*") for i in x["active"]], w["from"], w["to"], bio) for t, x in w["teams"].items()}
        games = [(a, b, duel(vector(lines[a]), vector(lines[b]))) for s in WEEKS if s["n"] == w["n"] for a, b in s["games"]]
        out.append({"n": w["n"], "from": w["from"], "to": w["to"], "active": {t: [i.strip("*") for i in x["active"]] for t, x in w["teams"].items()},
                    "cor": w.get("cor"), "t": lines, "v": {t: vector(x) for t, x in lines.items()}, "games": games, "bio": bio})
    return out


CACHE = {}


def once(fn):
    if fn not in CACHE:
        CACHE[fn] = fn()
    return CACHE[fn]


def results():
    """[{n, score: {team: (W, L, T)}, opp}] for every finished week: the official score when there is one, else the rebuilt one."""
    off, out = once(official), []
    for w in once(rebuild):
        sc, opp = {}, {}
        for a, b, r in w["games"]:
            sc[a], sc[b], opp[a], opp[b] = tally(r), tally({c: FLIP[x] for c, x in r.items()}), b, a
        sc.update(off.get(w["n"], {}))
        if opp and (w["n"] in off or not not_logged(w["from"], w["to"])):
            out.append({"n": w["n"], "score": sc, "opp": opp})
    return out


# ------------------------------------------------------------------------------------------------- the parts
@part("schedule", "matchups, week dates and lock times")
def schedule(P):
    S = {w["n"]: w for w in SITE["weeks"]}
    P.same(sorted(S), [w["n"] for w in WEEKS], "weeks on the calendar")
    lock = {p["n"]: p["start"] for p in SNAP.get("periods", [])}
    for w in WEEKS:
        s = S.get(w["n"], {})
        P.same((s.get("start"), s.get("end"), bool(s.get("po"))), (w["start"], w["end"], bool(w["po"])), f"week {w['n']}'s dates")
        P.same(sorted(tuple(sorted(g[1:])) for g in SITE["h2h"] if g[0] == w["n"]), sorted(tuple(sorted(g)) for g in w["games"]), f"week {w['n']}'s matchups")
        if not w["po"]:
            P.same(sorted(t for g in w["games"] for t in g), sorted(TEAMS), f"week {w['n']}: every team plays once")
        if w["n"] in lock:
            iso = lambda x: dt.datetime.fromisoformat(re.sub(r"\.\d+", "", re.sub(r"([+-]\d\d)(\d\d)$", r"\1:\2", x)))  # noqa: E731
            P.same(iso(s["lock"]) if s.get("lock") else None, iso(lock[w["n"]]), f"week {w['n']}'s lineup lock")
    P.same(SITE["capByYear"], [CFG["capByYear"][y] for y in YEARS], "the salary cap of each season")
    P.same(SITE["years"], YEARS, "the seasons on the contract sheet")


@part("standings", "records, places, win %, games back, divisions")
def standings(P):
    st = SNAP["standings"]
    rec = lambda r: (r["W"], r["L"], r["T"])  # noqa: E731
    pts = lambda r: (r["W"] + r["T"] / 2) / max(1, sum(rec(r)))  # noqa: E731
    top = max(st, key=pts) if st else None
    site, act = {r["t"]: r for r in SITE["standings"] or []}, (SITE["act"] or {}).get("rec") or {}
    for r in st:
        t = r["t"]
        s = site.get(t) or {}
        P.same((s.get("W"), s.get("L"), s.get("T")), rec(r), f"{NAME[t]}'s record")
        P.same(s.get("rank"), r["rank"], f"{NAME[t]}'s place")
        P.same(s.get("pct"), round(pts(r), 3), f"{NAME[t]}'s win %", 0.00051)
        P.same(s.get("gb"), ((top["W"] - r["W"]) + (r["L"] - top["L"])) / 2, f"{NAME[t]}'s games back")
        if act:
            P.same(rec(act[t]), rec(r), f"{NAME[t]}'s record as the season simulation starts from it")
        better = [u["t"] for u in st if pts(u) > pts(r) + 1e-9]
        if not len(better) < r["rank"] <= len(st) - sum(1 for u in st if pts(u) < pts(r) - 1e-9):
            P.note(f"Fantrax has {NAME[t]} at #{r['rank']} with {len(better)} teams on a better record")
    div = {t["code"]: t["div"] for t in SNAP["teams"].values()}
    P.same(SITE["divisions"], div, "divisions")
    # the weeks add up to the standings
    R = once(results)
    if st and sum(rec(st[0])) == len(R) * len(CATS) and len(SITE["history"]) == len(R):
        for r in st:
            mine = tuple(sum(w["score"][r["t"]][k] for w in R) for k in range(3))
            if mine != rec(r):
                P.note(f"{NAME[r['t']]}: the weeks add up to {show(mine)}, Fantrax's standings say {show(rec(r))}")
            w = SITE["wl"][r["t"]]
            P.same((w["W"], w["L"], w["T"]), mine, f"{NAME[r['t']]}'s weekly results added up")


@part("weeks", "category totals, matchup scores and the table after every finished week")
def weeks(P):
    W, off, S = once(rebuild), once(official), {w["n"]: w for w in SITE["history"]}
    filed = [w["n"] for w in W if w["games"]]
    if sorted(S) == filed + [len(filed) + 1]:   # (the site calls a week done after its last game, its file comes with the next build)
        P.note(f"week {len(filed) + 1} is over on the site and not filed in raw/ yet")
    else:
        P.same(sorted(S), filed, "finished weeks")
    run = {t: [0, 0, 0] for t in TEAMS}
    order = {r["t"]: i for i, r in enumerate(sorted(SNAP["standings"], key=lambda r: r["rank"]))}
    apart = []
    for w in W:
        n, s = w["n"], S.get(w["n"])
        if not s:
            continue
        hole = not_logged(w["from"], w["to"])
        if hole:
            P.note(f"week {n}: no game log for {', '.join(hole)}, its totals aren't compared")
        for t in TEAMS:
            if hole:
                break
            for i, c in enumerate(CATS):
                if c == "Cor" and (w["cor"] != "pbp" or s["cor"] != "pbp" or w["t"][t]["est"]):
                    continue   # (an estimated Cor: nothing to count it from)
                P.same(s["vec"][t][i], w["v"][t][c], f"week {n}, {NAME[t]}'s {c}", 0.006 if c == "GAA" else 1e-6)
            P.same(s["tot"][t]["GGP"], w["t"][t]["gGP"], f"week {n}, {NAME[t]}'s goalie games")
            P.same(s["tot"][t].get("SGP"), w["t"][t]["sGP"], f"week {n}, {NAME[t]}'s skater games")
        site = {frozenset((g["a"], g["b"])): g for g in s["games"]}
        for a, b, r in w["games"]:
            g = site.get(frozenset((a, b)))
            if not g:
                P.same(None, f"{NAME[a]} - {NAME[b]}", f"week {n}'s matchup")
                continue
            if g["a"] != a:
                a, b, r = b, a, {c: FLIP[x] for c, x in r.items()}
            if hole and n not in off:
                continue
            mine = off[n][a] if n in off else tally(r)
            both = off[n][b] if n in off else tally({c: FLIP[x] for c, x in r.items()})
            P.same((g["sa"]["W"], g["sa"]["L"], g["sa"]["T"]), mine, f"week {n}, {NAME[a]} against {NAME[b]}")
            P.same((g["sb"]["W"], g["sb"]["L"], g["sb"]["T"]), both, f"week {n}, {NAME[b]} against {NAME[a]}")
            if not hole and w["cor"] == "pbp":
                P.same([{1: "W", -1: "L", 0: "T", -2: "B"}[x] for x in g["r"]], [r[c] for c in CATS], f"week {n}, {NAME[a]} against {NAME[b]}, category by category")
                P.same(bool(g["off"]), n in off and tally(r) != off[n][a], f"week {n}, {NAME[a]} - {NAME[b]}: marked as different from Fantrax's score")
            if n in off and not hole and tally(r) != off[n][a]:
                tied = tally(r)[2] != off[n][a][2]
                near = sorted((abs(w["v"][a][c] - w["v"][b][c]) / (abs(w["v"][a][c]) + abs(w["v"][b][c]) + 1e-9), c) for c in CATS
                              if w["v"][a][c] is not None and w["v"][b][c] is not None and (tied or r[c] != "T"))[:3]
                apart.append(f"week {n} {NAME[a]} - {NAME[b]}, Fantrax {'-'.join(map(str, off[n][a]))}, the NHL's numbers {'-'.join(map(str, tally(r)))} (closest categories: {', '.join(c for _, c in near)})")
        sc = next((r["score"] for r in once(results) if r["n"] == n), None)
        if not sc or not run:
            run = None   # (a week nobody has a score for on file: the table can't be added up from here)
            continue
        run = {t: [run[t][k] + sc[t][k] for k in range(3)] for t in TEAMS}
        mine = sorted(TEAMS, key=lambda t: (-(run[t][0] + run[t][2] / 2), -run[t][0], order.get(t, 99)))
        P.same([r[0] for r in s["after"]], mine, f"the table after week {n}")
        P.same({r[0]: tuple(r[1:]) for r in s["after"]}, {t: tuple(run[t]) for t in TEAMS}, f"the records after week {n}")
    if apart:
        P.note(f"{len(apart)} of {sum(len(w['games']) for w in W)} matchups scored otherwise by Fantrax than by the NHL's numbers (the site shows Fantrax's): " + "; ".join(apart))
    gone = [w["n"] for w in W if w["games"] and w["n"] not in off]
    if gone:
        P.note(f"no official Fantrax score on file for week(s) {', '.join(map(str, gone))}: rebuilt from the lineups")
    # the week in progress
    L = SITE.get("liveWeek")
    if L and not L.get("est") and not L.get("live") and L.get("to") and L["to"] <= max(LOGS, default="") and not not_logged(L["from"], L["to"]):
        cur = SNAP.get("current") or {}
        bio = W[0]["bio"] if W else {p["id"].strip("*"): (p["nhl"], p["pos"]) for p in SITE["players"]}
        for t in TEAMS:
            act = [i.strip("*") for i in L["teams"][t].get("active") or []]
            if cur.get("period") == L["week"]:
                P.same(sorted(act), sorted(cur["active"][t]), f"{NAME[t]}'s locked lineup in week {L['week']}")
            x, s = team_line(act, L["from"], L["to"], bio), L["teams"][t]["tot"]
            for k in ("PtD", "G", "A", "PIM", "SOG", "STP", "Hit", "Blk", "Tk", "W", "GA", "SA", "SHO") + (("Cor",) if L.get("cor") == "pbp" and not x["est"] else ()):
                P.same(s.get(k), x[k], f"week {L['week']} so far, {NAME[t]}'s {k}")


@part("streaks", "runs, head-to-head and the record book")
def streaks(P):
    W, R = once(rebuild), once(results)
    if not R or len(R) < len(SITE["history"]):
        return P.note("not every finished week can be scored from the files here: streaks and records are not compared")
    res = {t: ["W" if r["score"][t][0] > r["score"][t][1] else "L" if r["score"][t][0] < r["score"][t][1] else "T" for r in R] for t in TEAMS}
    longest = lambda seq, k: max([len(x) for x in re.findall(k + "+", "".join(seq))] or [0])  # noqa: E731
    now = lambda seq: len(re.search(re.escape(seq[-1]) + "+$", "".join(seq))[0])  # noqa: E731
    for s in SITE["streaks"]:
        q = res[s["t"]]
        P.same((s["cur"], s["curK"], s["bestW"], s["bestL"]), (now(q), q[-1], longest(q, "W"), longest(q, "L")), f"{NAME[s['t']]}'s streaks (now, longest winning, longest losing)")
        P.same([tuple(x[:6]) for x in SITE["rows"][s["t"]]], [(r["n"], r["opp"][s["t"]], *r["score"][s["t"]], y) for r, y in zip(R, q)], f"{NAME[s['t']]}'s season week by week")
    # what each team did category by category (the rebuilt weeks) and against everyone every week
    play = [w for w in W if w["games"]]
    if any(w["cor"] != "pbp" for w in play) or any(not_logged(w["from"], w["to"]) or any(x["est"] for x in w["t"].values()) for w in play):
        return P.note("a finished week isn't fully in the game logs: category runs, all-play and records are not compared")
    seq = defaultdict(list)
    for w in play:
        for a, b, r in w["games"]:
            for c in CATS:
                seq[a, c].append((w["n"], FLIP[FLIP[r[c]]].replace("B", "L")))
                seq[b, c].append((w["n"], FLIP[r[c]].replace("B", "L")))
    cur = {(x["t"], CATS[x["c"]]): (x["k"], x["n"]) for x in SITE["catCur"]}
    best = {(x["t"], CATS[x["c"]]): x["n"] for x in SITE["catBest"]}
    for (t, c), q in seq.items():
        q = [x[1] for x in q]
        P.same(cur.get((t, c)), None if q[-1] == "T" else (q[-1], now(q)), f"{NAME[t]}'s current run in {c}")
        P.same(best.get((t, c), 0), longest(q, "W"), f"{NAME[t]}'s longest run of {c} won")
        P.same(tuple(SITE["rec"][t][CATS.index(c)]), (q.count("W"), q.count("L"), q.count("T")), f"{NAME[t]}'s {c} record")
    all_play = {t: 0.0 for t in TEAMS}
    pair = defaultdict(lambda: [0, 0, 0, 0, 0, 0])
    for w in play:
        for a in TEAMS:
            for b in TEAMS:
                if a != b:
                    x = tally(duel(w["v"][a], w["v"][b]))
                    y = tally(duel(w["v"][b], w["v"][a]))
                    for k in range(3):
                        pair[a, b][k] += x[k]
                    pair[a, b][3 if x[0] > y[0] else 4 if x[0] < y[0] else 5] += 1
                    all_play[a] += (x[0] + x[2] / 2) / (len(TEAMS) - 1)
    for a in TEAMS:
        P.same(SITE["allPlay"][a], all_play[a], f"{NAME[a]}'s all-play points", 1e-6)
        for b in TEAMS:
            if a != b:
                m = SITE["h2hAll"][a][b]
                P.same([m["W"], m["L"], m["T"]] + m["wk"], pair[a, b], f"{NAME[a]} against {NAME[b]} every week (all-play)")
    # the season so far by category: the average week (7 days' worth) and its rank
    days = sum((dt.date.fromisoformat(w["end"]) - dt.date.fromisoformat(w["start"])).days + 1 for w in WEEKS if w["n"] in {x["n"] for x in play})
    for i, c in enumerate(CATS):
        tot = {t: sum((w["t"][t] for w in play), Counter()) for t in TEAMS}
        for t in TEAMS:   # (Counter's + drops negative sums: Cor)
            tot[t]["Cor"] = sum(w["t"][t]["Cor"] for w in play)
        v = {t: vector(tot[t])[c] if c in ("GAA", "SV") else vector(tot[t])[c] * 7 / days for t in TEAMS}
        for t in TEAMS:
            P.same(SITE["avg"][t][i], v[t], f"{NAME[t]}'s average week in {c}", 0.006 if c == "GAA" else 1e-6)
            if v[t] is not None:
                P.same(SITE["rankT"][t][i], 1 + sum(1 for u in TEAMS if v[u] is not None and abs(v[u] - v[t]) > 1e-9 and (v[u] < v[t]) == (c == "GAA")), f"{NAME[t]}'s rank in {c}")
        # the best team week (weeks under the goalie minimum don't count for the categories it decides)
        ws = [(w["v"][t][c], t, w["n"]) for w in play for t in TEAMS if w["v"][t][c] is not None and not (c in MIN_CATS and w["v"][t]["gGP"] < MIN_GP)]
        top = (min if c == "GAA" else max)(x[0] for x in ws)
        s = SITE["recCats"][i]
        P.same(s["v"], top, f"the best {c} week", 0.006 if c == "GAA" else 1e-6)
        P.same(sorted(map(tuple, s["at"])), sorted((t, n) for v0, t, n in ws if abs(v0 - top) < 1e-9), f"who had the best {c} week")
        P.same(s["avg"], sum(x[0] for x in ws) / len(ws), f"the average {c} week", 0.006 if c == "GAA" else 1e-6)
    # the best weeks by a player in a locked lineup
    MARK = {"Goals": lambda x: x["G"], "Assists": lambda x: x["A"], "Points": lambda x: x["G"] + x["A"], "Shots": lambda x: x["SOG"], "Hits": lambda x: x["Hit"], "Blocks": lambda x: x["Blk"],
            "PIM": lambda x: x["PIM"], "Special-teams points": lambda x: x["STP"], "Takeaways": lambda x: x["Tk"],
            "Goalie wins": lambda x: x["W"], "Saves": lambda x: x["SVS"], "Shutouts": lambda x: x["SHO"], "Save % (2+ GP)": lambda x: x["SVS"] / x["SA"] if x["GP"] >= 2 and x["SA"] else 0}
    lines = []
    for w in play:
        for t in TEAMS:
            for i in w["active"][t]:
                nid, pos = w["bio"].get(i, (None, None))
                if nid:
                    lines.append((sums(nid, pos == "G", w["from"], w["to"]), pos == "G", i, t, w["n"]))
    for label, top, more in SITE["highs"]:
        if label not in MARK:
            P.note(f"the record book has a new list this check doesn't know: {label}")
            continue
        g = label in ("Goalie wins", "Saves", "Shutouts", "Save % (2+ GP)")
        rows = sorted(((MARK[label](x), n, i, t) for x, goalie, i, t, n in lines if goalie == g and MARK[label](x) > 0), key=lambda r: (-r[0], r[1]))
        P.same([round(x[0], 6) for x in top], [round(r[0], 6) for r in rows[:3]], f"the best player weeks, {label}")
        for v, pid, t, n in top:
            P.same(next((r[0] for r in rows if (r[1], r[2], r[3]) == (n, pid.strip("*"), t)), None), v, f"{label}: {pid} for {NAME[t]} in week {n}")
        if len(rows) > 3:
            P.same(more, sum(1 for r in rows if abs(r[0] - rows[2][0]) < 1e-9) - sum(1 for r in rows[:3] if abs(r[0] - rows[2][0]) < 1e-9), f"{label}: how many more are level with third")


@part("rosters", "owner, slot, contract type, salary, waivers, the contract years on the sheet")
def rosters(P):
    site = {p["id"].strip("*"): p for p in SITE["players"]}
    for i, r in SNAP["rosters"].items():
        p = site.get(i)
        who = (SNAP["names"].get(i) or {}).get("n", i)
        if not p:
            P.same(None, NAME[r["gm"]], f"{who}, on a roster")
            continue
        P.same((p["gm"], p["fs"], p["ct"], p["sal"]), (r["gm"], r["slot"], r["ct"], r["sal"]), f"{who}: team, slot, contract, salary")
        nm = SNAP["names"].get(i)
        if nm:
            P.same(names_agree(p["n"], " ".join(reversed(nm["n"].split(",", 1)))), True, f"{who} is called {p['n']}")
    extra = [p["n"] for i, p in site.items() if p["gm"] and i not in SNAP["rosters"]]
    P.same(extra, [], "players on a team who aren't on its Fantrax roster")
    for t in TEAMS:
        P.same(len(SITE["rosters"][t]), sum(1 for r in SNAP["rosters"].values() if r["gm"] == t), f"{NAME[t]}'s roster size")
    wv = {i for i in SNAP.get("waivers", []) if i not in SNAP["rosters"]}
    P.same(sorted(i for i, p in site.items() if p["wv"]), sorted(i for i in wv if i in site), "players on waivers")
    elig = SNAP.get("elig") or {}
    for i, p in site.items():
        if i in elig and not p["G"]:
            P.same(bool(p.get("fd")), {"F", "D"} <= set(elig[i].split(",")), f"{p['n']} can play forward and defense")
    # the lineup and roster limits on Fantrax
    lim = (SNAP["league"].get("roster") or {})
    for t in TEAMS:
        n = Counter(r["slot"] for r in SNAP["rosters"].values() if r["gm"] == t)
        if lim and n["A"] + n["R"] > lim.get("maxTotalPlayers", 99):
            P.note(f"{NAME[t]} has {n['A'] + n['R']} players on the active roster (Fantrax's limit: {lim['maxTotalPlayers']})")
    for i, p in site.items():
        if p["gm"]:
            P.same([x if isinstance(x, (int, float)) else (x or None) for x in p["cy"]], once(contracts)["years"].get(i), f"{p['n']} ({NAME[p['gm']]}), his contract by season", 0.0011)
    for x in once(contracts)["odd"]:
        P.note(x)


def sheet_rows():
    import openpyxl
    warnings.filterwarnings("ignore")
    ws = openpyxl.load_workbook(raw(CFG["contractSheet"]), data_only=True, read_only=True)["Contract Sheet"]
    rows = ws.iter_rows(values_only=True)
    head = [str(h or "").strip() for h in next(rows)]
    out = []
    for r in rows:
        d = dict(zip(head, r))
        if d.get("Player"):
            yrs = [d.get(y) for y in YEARS]
            out.append({"n": str(d["Player"]).strip(), "pos": d["Position"], "gm": CODE.get(d["GM"]) if d["GM"] else None, "ct": d["Contract"], "signed": d["Contract Signed"],
                        "y": [round(float(v), 3) if isinstance(v, (int, float)) else (("RFA" if "RFA" in v else "UFA" if "UFA" in v else None) if isinstance(v, str) else None) for v in yrs]})
    return out


def contracts():
    """Each rostered player's deal by season: Fantrax's salary now, the contract sheet's seasons after it when the sheet
    has that deal (same team, or traded with the same type and salary), else what the rules give a signing after the sheet
    was made: MNR nothing beyond now, ELC two years, a free agent one, an auction bid the length its price sets."""
    rows, out, odd, dead = sheet_rows(), {}, [], []
    by = defaultdict(list)
    for r in rows:
        by[plain(r["n"])[-1]].append(r)
    names = {p["id"].strip("*"): p for p in SITE["players"]}
    bands = CFG["auctionBands"]
    b = bands[max((k for k in bands if k.isdigit() and int(k) <= Y0), key=int)]["bands"]
    used = {}
    pays = lambda r: isinstance(r["y"][0], float)  # noqa: E731
    for i, p in SNAP["rosters"].items():
        n, sal = names[i]["n"] if i in names else SNAP["names"][i]["n"], p["sal"] / 1e6
        hit = [r for r in by.get(plain(n)[-1], []) if names_agree(r["n"], n) and r["pos"] == p["pos"]]
        exact = [r for r in hit if plain(r["n"]) == plain(n)]
        hit = [r for r in exact or hit if r["ct"] != "FA"]
        mine = [r for r in hit if p["ct"] != "FA" and (r["gm"] == p["gm"] or (r["ct"] == p["ct"] and pays(r) and abs(r["y"][0] - sal) < 0.0011))]
        if len(mine) > 1:
            mine = sorted(mine, key=lambda r: (pays(r), pays(r) and abs(r["y"][0] - sal) < 0.0011, r["signed"] or 0))[-1:]
        if mine:
            r = mine[0]
            used[id(r)] = i
            if r["gm"] == p["gm"] and r["ct"] != p["ct"]:
                odd.append(f"{n} ({NAME[p['gm']]}) is {p['ct']} ${sal:.2f}M on Fantrax and {r['ct']} on the contract sheet (the site goes by Fantrax)")
            if pays(r) and abs(r["y"][0] - sal) > 0.0011:
                odd.append(f"{n} ({NAME[p['gm']]}) earns ${sal:.2f}M on Fantrax and ${r['y'][0]:.2f}M on the contract sheet")
            y = list(r["y"])
        elif p["ct"] == "MNR":
            y = [0.0] + [None] * 6
        elif p["ct"] == "ELC1":
            y = [CFG["elc"]["salary"], CFG["elc"]["salary"], "RFA"] + [None] * 4
        elif p["ct"] == "BID":
            term = [t for lo, hi, t in b if sal >= lo][-1:] or [1]
            y = ([sal] * term[0] + ["UFA"] + [None] * 7)[:7]
        else:
            y = [sal, "UFA" if p["ct"] == "FA" else "RFA"] + [None] * 5
        if p["ct"] == "MNR":
            y[0] = 0.0
        elif isinstance(y[0], (int, float)):
            y[0] = sal
        out[i] = [round(v, 3) if isinstance(v, float) else v for v in y]
    return {"years": out, "odd": odd, "rows": rows, "used": used, "by": by, "dead": dead}


def dead_cap():
    """{(team, name): [$M by season]}: half of every remaining season of a dropped auction, RFA or entry-level deal. From
    the sheet (a deal nobody is on any more, paid by the team that had it last) and the drops in the nightly log; the
    commissioner's own list replaces what it names."""
    counts, pct, C = set(CFG["deadCapContracts"]), CFG["deadCapPct"], once(contracts)
    hold = {i: r for i, r in SNAP["rosters"].items()}
    names = {p["id"].strip("*"): p["n"] for p in SITE["players"]}
    out = {}
    last = {}   # (surname, first initial, salary, type) -> who had the contract last, trades included
    for e in MOVES:
        if e["type"] == "move" and e.get("sal"):
            n = plain(names.get(e["id"], e.get("n", "")))
            last[n[-1], n[0][0], e["ct"], e["sal"], e["from"]] = e["to"]
    for r in C["rows"]:
        if not r["gm"] or r["ct"] not in counts or id(r) in C["used"]:
            continue
        amt = [round(v * pct, 3) if isinstance(v, float) and v > 0 else 0 for v in r["y"]]
        n = plain(r["n"])
        gm = r["gm"]
        for _ in range(9):
            nxt = last.get((n[-1], n[0][0], r["ct"], round((r["y"][0] or 0) * 1e6) if isinstance(r["y"][0], float) else 0, gm))
            if not nxt:
                break
            gm = nxt
        on = [i for i, q in hold.items() if q["gm"] == gm and q["ct"] != "FA" and names_agree(names.get(i, ""), r["n"]) and q["pos"] == r["pos"]]
        if any(amt) and not on:
            out[gm, " ".join(n)] = amt
    for e in MOVES:   # a drop of a deal the sheet doesn't have (signed after it was made)
        if e["type"] != "drop" or e["ct"] not in counts or not e.get("sal") or not f"{Y0}-07-01" <= e["d"] < f"{Y0 + 1}-07-01":
            continue
        n = " ".join(plain(names.get(e["id"]) or " ".join(reversed(e.get("n", "").split(",")))))
        back = hold.get(e["id"])
        if (e["from"], n) in out or (back and back["gm"] == e["from"] and back["ct"] != "FA"):
            continue
        out[e["from"], n] = [round(e["sal"] / 1e6 * pct, 3)] + [0] * 6
    path = league_files(RAW).get("cap_penalties.csv", "")
    for r in csv_rows(path) if os.path.exists(path) else []:
        if r.get("team") and r.get("player"):
            key = (CODE.get(r["team"], r["team"]), " ".join(plain(r["player"])))
            out[key] = [round(num(r.get(y)), 3) for y in YEARS]
    return {k: v for k, v in out.items() if any(v)}


@part("cap", "payroll, IR and Minors relief, dead cap, traded cap, space, by team and season")
def cap(P):
    C, D = once(contracts), once(dead_cap)
    site = defaultdict(lambda: [0] * 7)
    for x in SITE["penalties"]:
        k = (x["gm"], " ".join(plain(x["n"])))
        site[k] = [a + b for a, b in zip(site[k], x["amt"])]
    for k in sorted(set(site) | set(D)):
        P.same(site.get(k), D.get(k), f"dead cap of {NAME[k[0]]} for {k[1].title()}")
    caps = SNAP.get("caps") or {}
    base = CFG["capByYear"][YEARS[0]]
    traded = defaultdict(float)
    for e in MOVES:
        if e["type"] == "cap" and e["d"] >= f"{Y0}-07-01":
            traded[e["to"]] += e["amt"] / 1e6
            traded[e["from"]] -= e["amt"] / 1e6
    for t in TEAMS:
        own = caps[t] / 1e6 if t in caps else base
        if abs(own - base - traded[t]) > 0.0011:
            P.note(f"{NAME[t]}'s cap on Fantrax is ${own:.2f}M; the logged trades make it ${base + traded[t]:.2f}M")
        ros = {i: r for i, r in SNAP["rosters"].items() if r["gm"] == t}
        for y, lab in enumerate(YEARS):
            s, room = SITE["cap"][t][y], own if y == 0 else CFG["capByYear"][lab]
            pay = ir = mn = 0
            for i, r in ros.items():
                v = C["years"][i][y]
                v = v if isinstance(v, (int, float)) else 0
                if y == 0 and r["slot"] == "IR" and CFG.get("irCapExempt", True):
                    ir += v
                elif y == 0 and r["slot"] == "M" and CFG.get("minorsCapExempt", True):
                    mn += v
                else:
                    pay += v
            dead = sum(v[y] for k, v in D.items() if k[0] == t)
            for k, mine in (("total", pay + dead), ("ir", ir), ("mn", mn), ("dead", dead), ("cap", room), ("space", room - pay - dead)):
                P.same(s[k], mine, f"{NAME[t]}, {lab}, {dict(total='committed', ir='on IR, off the cap', mn='in the Minors, off the cap', dead='dead cap', cap='its own cap', space='space')[k]} ($M)", 0.0006)
        P.same(SITE["cap"][t][0]["n"], len(ros), f"{NAME[t]}'s contracts this season")


@part("career", "career NHL games and who has graduated")
def career(P):
    """Seasons through 2021-22 from raw/nhl-history, last season from Fantrax's export, this one from the game logs; the
    three between them exist only in the site's own season lines, so those are checked against the raw ones around them."""
    hist = {}
    for f in glob.glob(os.path.join(ROOT, "raw", "nhl-history", "*.json")):
        d = load(f)
        hist[d["season"]] = {**{k: v[0] for k, v in d["sk"].items()}, **{k: v[0] for k, v in d["g"].items()}}
    last = {r["ID"].strip("*"): int(num(r["GP"])) for kind in ("Goalies_Official", "Skaters_Official") for r in fantrax_export(kind, -1)}
    sid = lambda k: (Y0 + k) * 10001 + 1  # noqa: E731
    end, sk, gl = through(), *SITE["grad"]
    if not_logged(f"{Y0}-07-01", end):
        P.note("this season's game logs have a hole: career games are checked up to last season")
    P.same([sk, gl], [CFG["graduation"]["skaterGP"], CFG["graduation"]["goalieGP"]], "the graduation lines")
    est, off = [], 0
    for p in SITE["players"]:
        i, nid = p["id"].strip("*"), str(p["nhl"])
        if not p["nhl"] or p.get("est"):
            if p["gm"]:
                est.append(p["n"])
            continue
        lines = Counter()
        for r in (SITE["career"].get(p["id"]) or []) + (p.get("car") or []):
            if r[1] == "NHL":
                lines[r[0]] += r[3]
        now = sums(nid, p["G"], f"{Y0}-07-01", end)["GP"]
        for s, d in hist.items():
            P.same(lines.get(s, 0), d.get(nid, 0), f"{p['n']}'s NHL games in {s // 10000}-{s % 100:02d}")
        P.same(lines.get(sid(-1), 0), last.get(i, 0), f"{p['n']}'s NHL games in {Y0 - 1}-{Y0 % 100:02d}") if i in last else None
        mine = sum(v for s, v in lines.items() if s < sid(-1) and s not in hist) + sum(d.get(nid, 0) for d in hist.values()) + (last[i] if i in last else lines.get(sid(-1), 0)) + now
        if not_logged(f"{Y0}-07-01", end):
            continue
        if abs(p["cgp"] - mine) == 1:
            off += 1
            P.n += 1
        else:
            P.same(p["cgp"], mine, f"{p['n']}'s career NHL games")
        if p["need"] is not None:
            P.same(p["need"] <= 0, mine >= (gl if p["pos"] == "G" else sk), f"{p['n']} ({NAME[p['gm']]}, MNR) has graduated")
            if SITE.get("grads") is None:
                continue
            g = SITE["grads"].get(p["id"])
            P.same(bool(g), mine >= (gl if p["pos"] == "G" else sk), f"{p['n']} on the list of graduated MNR players")
            if g and g[0]:   # the day of the game that did it
                cum, when = mine - now, None
                for d, x in LOGS.items():
                    if d <= end and nid in x["g" if p["G"] else "s"]:
                        cum += 1
                        if cum == (gl if p["pos"] == "G" else sk):
                            when = d
                P.same(g[0], when, f"the day {p['n']} graduated")
    if off:   # (career_games() in tools/build_data.py keeps the two together; a build made before it could be a night apart)
        P.note(f"{off} players' career games are one off the game logs: a page of the NHL read before or after last night's games")
    if SITE.get("grads") is None:
        P.note("data/league.js has no list of graduated MNR players (built before that list was added): the day each graduated isn't compared")
    if est:
        P.note("career games estimated by the site (no NHL page): " + ", ".join(est))


@part("picks", "who owns every draft pick")
def picks(P):
    key = lambda x: (x["year"], x["round"], x["orig"])  # noqa: E731
    fx = {key(x): x["owner"] for x in SNAP["picks"]}
    # replay: every team starts with its own; the trade exports and the nightly log move them
    own, log = {(y, r, t): t for y in CFG["leagueDraft"]["pickYears"] for r in range(1, CFG["leagueDraft"]["rounds"] + 1) for t in TEAMS}, []
    for date, frm, to, what in once(trade_rows):
        if what[0] == "pick":
            log.append((date, what[1:], frm, to))
    log += [(e["d"], (e["year"], e["round"], e["orig"]), e["from"], e["to"]) for e in TRADED if e["type"] == "pick"]
    for d, k, frm, to in sorted(log, key=lambda x: x[0]):
        if k in own:
            if own[k] not in (frm, to):
                P.note(f"{k[0]} round {k[1]} pick of {NAME[k[2]]}: traded by {NAME[frm]} on {d}, but {NAME[own[k]]} had it")
            own[k] = to
    site = {key(x): x["owner"] for x in SITE["picks"]}
    for k in sorted(set(own) | set(fx)):
        P.same(site.get(k), fx.get(k, own.get(k)), f"the {k[0]} round {k[1]} pick of {NAME[k[2]]}")
        if k in fx and k in own and fx[k] != own[k]:
            P.note(f"the {k[0]} round {k[1]} pick of {NAME[k[2]]}: Fantrax's list says {NAME[fx[k]]}, the trades on file {NAME[own[k]]} (the site goes by Fantrax)")
    P.same(sorted(set(site) - set(own) - set(fx)), [], "picks nobody has on file")
    for t in TEAMS:
        P.same(sorted(SITE["picksOf"][t]), sorted(f"{k[0]}-{k[1]}-{k[2]}" for k, o in fx.items() if o == t), f"{NAME[t]}'s picks")


def trade_rows():
    """[(day, from, to, asset)] of the uploaded Fantrax trade exports; asset = ("pick", year, round, original team), ("cap", $) or ("player", name)."""
    out = []
    for f in [p for n, p in league_files(RAW).items() if n.startswith("trades") and n.endswith(".csv")]:
        for r in csv_rows(f):
            d = dt.datetime.strptime(re.sub(r"^\w+ ", "", r["Date (EDT)"]).split(",")[0] + r["Date (EDT)"].split(",")[1], "%b %d %Y").date().isoformat()
            n = r["Player"].strip()
            pk, money = re.match(r"(\d{4}) Draft Pick, Round (\d+) \((.*)\)$", n), re.match(r"Salary Cap: \$([\d,]+)", n)
            what = ("pick", int(pk[1]), int(pk[2]), CODE.get(pk[3], pk[3])) if pk else ("cap", int(num(money[1]))) if money else ("player", n)
            row = (d, CODE.get(r["From"], r["From"]), CODE.get(r["To"], r["To"]), what)
            if row not in out:   # (two exports can overlap)
                out.append(row)
    return out


def all_trades():
    """([(day, from, to, asset)], notes): the uploaded trade exports plus what the nightly log saw changing teams both ways."""
    names, mine, odd = {p["id"].strip("*"): p["n"] for p in SITE["players"]}, list(once(trade_rows)), []
    logged = defaultdict(list)
    for e in TRADED:
        if e["type"] in ("move", "pick", "cap") and e.get("to") and e.get("from"):
            logged[e["d"]].append(e)
    for d, evs in sorted(logged.items()):
        for e in evs:
            what = ("pick", e["year"], e["round"], e["orig"]) if e["type"] == "pick" else ("cap", e["amt"]) if e["type"] == "cap" else ("player", names.get(e["id"], e["id"]))
            if any(abs((day(d) - day(r[0])).days) <= 4 and r[1:3] == (e["from"], e["to"]) and (r[3] == what or (what[0] == "player" == r[3][0] and names_agree(what[1], r[3][1]))) for r in once(trade_rows)):
                continue   # (in an uploaded export already)
            team = {x["from"] for x in evs} | {x["to"] for x in evs}
            if e["type"] == "move" and not any(x is not e and (x["from"] == e["to"] or (x["type"] != "move" and team >= {x["from"], x["to"]} and {x["from"], x["to"]} & {e["from"], e["to"]})) for x in evs):
                odd.append(f"{what[1]} went from {NAME[e['from']]} to {NAME[e['to']]} on {d} with nothing coming back (a waiver claim, or half a trade)")
                continue
            mine.append((d, e["from"], e["to"], what))
    return mine, odd


@part("moves", "trades, pickups and drops with their dates")
def moves(P):
    names = {p["id"].strip("*"): p["n"] for p in SITE["players"]}
    site = []
    for t in SITE["trades"]:
        P.same(sorted(t["teams"]), sorted({m[k] for m in t["moves"] for k in ("from", "to")}), f"the teams in the trade of {t['date']}")
        for m in t["moves"]:
            P.same(m["date"], t["date"], f"{m['label']} in the trade of {t['date']}: its date")
            what = ("pick", m["year"], m["round"], m["orig"]) if m["kind"] == "pick" else ("cap", round(m["amt"] * 1e6)) if m["kind"] == "cap" else ("player", m["label"])
            site.append((m["date"], m["from"], m["to"], what))
            if m["kind"] == "player" and m.get("id"):
                P.same(names_agree(names.get(m["id"].strip("*"), ""), m["label"]), True, f"the trade of {t['date']}: {m['label']} is linked to {names.get(m['id'].strip('*'))}")
    mine, odd = once(all_trades)
    for x in odd:
        P.note(x)
    P.same(len(site), len(mine), "how many players, picks and cap amounts have been traded")
    a, b = Counter(site), Counter(mine)
    for x in (a - b):
        other = [y for y in (b - a) if y[1:] == x[1:]]
        P.same(f"{x[0]}", other[0][0] if other else None, f"the trade of {x[3]} from {NAME.get(x[1])} to {NAME.get(x[2])}")
    for x in (b - a):
        if not any(y[1:] == x[1:] for y in (a - b)):
            P.same(None, x[0], f"the trade of {x[3]} from {NAME.get(x[1])} to {NAME.get(x[2])}")
    # pickups and drops: every line of the nightly log, as it stands
    k = lambda e: (e["d"], str(e["id"]).strip("*"), e["type"], e.get("from"), e.get("to"), e.get("ct"), e.get("sal"))  # noqa: E731
    S, M = Counter(map(k, SITE["moves"])), Counter(map(k, MOVES[-400:]))
    for x in (M - S):
        P.same(None, x, "a move in the nightly log")
    for x in (S - Counter(map(k, MOVES))):
        P.same(x, None, "a move on the site")
    P.n += sum(M.values())
    # the log replayed lands on today's rosters
    at = {}
    for e in MOVES:
        if e["type"] in ("add", "drop", "move"):
            was = at.get(e["id"], "?")
            if was != "?" and was != e.get("from"):
                P.note(f"{names.get(e['id'], e.get('n', e['id']))}: {e['type']} on {e['d']} from {NAME.get(e.get('from'), 'free agency')}, but the log had him with {NAME.get(was, 'nobody')}")
            at[e["id"]] = e.get("to")
    for i, t in at.items():
        now = (SNAP["rosters"].get(i) or {}).get("gm")
        if now != t:
            P.note(f"{names.get(i, i)}: the log's last move puts him with {NAME.get(t, 'nobody')}, today's Fantrax roster with {NAME.get(now, 'nobody')}")


@part("totals", "season and last-14-days numbers of every player, the category leaders")
def totals(P):
    end, F = through(), SITE.get("form") or {}
    hole = not_logged(f"{Y0}-07-01", end)
    if hole or (LOGS and max(LOGS) < end and CORS.get(end)):
        return P.note(f"no game log for {', '.join(hole) or end}: the players' totals are not compared")
    seen, ids = defaultdict(list), set()
    late = est = 0
    S = [p for p in SITE["players"] if p["nhl"]]
    for p in S:
        seen[p["nhl"]].append(p["n"])
        ids.add(str(p["nhl"]))
        for key, d0, lab in (("ytd", f"{Y0}-07-01", "this season"), ("l14", F.get("from"), "the last 14 days")):
            if not d0:
                continue
            x, s = sums(p["nhl"], p["G"], d0, end), p.get(key)
            if not s and not x["GP"]:
                continue
            if p["G"]:
                mine = [x["GP"], x["W"], x["GA"] * 60 / x["TOI"] if x["TOI"] else 0, x["SVS"] / x["SA"] if x["SA"] else 0, x["SHO"]]
            else:
                mine = [x["GP"], x["G"] + x["A"] if p["pos"] == "D" else 0] + [x[k] for k in ("G", "A", "PIM", "SOG", "STP", "Hit", "Blk", "Tk", "Cor")]
            s = s[:len(mine)] if s else None
            if s and x["est"]:
                s, mine, est = s[:-1], mine[:-1], est + 1
            if s and s[0] == mine[0] and any(a != b for a, b in zip(s, mine)) and all(abs(a - b) <= (0.02 if p["G"] else 2) for a, b in zip(s, mine)):
                if any(abs(a - b) > (0.0021 if p["G"] else 1e-6) for a, b in zip(s, mine)):
                    late += 1   # the same games, a number or two apart: an NHL correction after the log's day was final
                P.n += 1
                continue
            P.same(s, mine, f"{p['n']}, {lab}")
    if late:
        (P.note if late <= 0.02 * len(S) else P.bad.append)(f"{late} players' numbers are a little off the game logs over the same games (an NHL correction made after that day was filed)")
    if est:
        P.note(f"Cor of {est} player lines isn't compared: some of the games aren't counted from the NHL's play-by-play yet")
    for nid, n in seen.items():
        if len(n) > 1:
            P.same(n, n[:1], f"NHL player {nid} is on the site once")
    # who he is: the NHL's roster has the same name and position under that id
    R = load(raw("rosters", "last.json"), {})
    info = R.get("info") or {}
    for i, n in Counter(i for x in LOGS.values() for k in "sg" for i in x[k] if i not in ids).items():
        nm = info.get(i, [f"NHL player {i}"])[0]
        lost = [p["n"] for p in SITE["players"] if not p["nhl"] and p["n"] == nm]
        if lost:
            P.same("no NHL games", f"{n} games", f"{nm} is on the site without his NHL numbers")
        else:
            P.note(f"{nm} has played {n} NHL game{'s' if n > 1 else ''} this season and isn't on the site")
    team = {str(i): t for t, x in (R.get("teams") or {}).items() for i in x}
    for p in S:
        nm, pos = info.get(str(p["nhl"]), (None, None))
        if nm:
            if not names_agree(p["n"], nm) and plain(p["n"])[-1] != plain(nm)[-1]:
                P.same(p["n"], nm, f"NHL player {p['nhl']}")
            P.same(p["G"], pos == "G", f"{p['n']} is a goalie")
            if p["pos"] != ("G" if pos == "G" else "D" if pos == "D" else "F") and not p.get("fd"):
                P.note(f"{p['n']} is {p['pos']} on Fantrax and {pos} on the NHL's roster")
            P.same(p["nt"], team.get(str(p["nhl"])), f"{p['n']}'s NHL team")
    # the leaders of each category
    for k, i in {"Pt-D": 1, "G": 2, "A": 3, "PIM": 4, "SOG": 5, "STP": 6, "Hit": 7, "Blk": 8, "Tk": 9, "Cor": 10}.items():
        site = sorted((-p["ytd"][i], p["n"]) for p in S if not p["G"] and p.get("ytd"))[:10]
        if k == "Cor" and est:
            continue
        mine = sorted((-(lambda x: x["G"] + x["A"] if i == 1 else x[k])(sums(p["nhl"], False, f"{Y0}-07-01", end)), p["n"]) for p in S if not p["G"] and (i != 1 or p["pos"] == "D"))[:10]
        P.same([(n, -v) for v, n in site], [(n, -v) for v, n in mine], f"the ten leaders in {k}")
    # last season, from Fantrax's own export
    COL = {"S": ("GP", "Pt-D", "G", "A", "PIM", "SOG", "STP", "Hit", "Blk", "Tk", "Cor"), "G": ("GP", "W", "GAA", "SV%", "SHO")}
    rows = {r["ID"]: [num(r[c]) for c in COL["S"]] for r in fantrax_export("Skaters_Official", -1)}
    grows = {r["ID"]: [num(r[c]) for c in COL["G"]] for r in fantrax_export("Goalies_Official", -1)}
    for p in SITE["players"]:
        x = (grows if p["G"] else rows).get(p["id"])
        if x and p.get("s25"):
            P.same(p["s25"], x, f"{p['n']}'s {Y0 - 1}-{Y0 % 100:02d} line")


@part("games", "every game log line, player streaks, goalies' quality starts, the best team days")
def games(P):
    end = through()
    if not SITE["logs"] or not_logged(f"{Y0}-07-01", end):
        return P.note("the game logs have a hole or aren't on the site yet: nothing to compare")
    site = defaultdict(list)
    for t, x in SITE["logs"].items():
        for i, rows in x["p"].items():
            for r in rows:
                site[i].append(((day(x["day0"]) + dt.timedelta(days=r[0])).isoformat(), t, *r[1:]))
    who = {str(p["nhl"]): p for p in SITE["players"] if p["nhl"]}
    mine = defaultdict(list)
    for d in DAYS:
        cor = {i: v for g in (CORS.get(d) or {}).values() for i, v in g["pl"].items()}
        for k in "sg":
            for nid, r in LOGS[d][k].items():
                p = who.get(nid)
                if p and d <= end:
                    mine[p["id"]].append((d, r, cor.get(nid) if k == "s" else None))
    file = SITE.get("streakFile") or {}
    tot = [sum(r[k] for p in SITE["players"] if p["G"] for d, r, c in mine.get(p["id"], [])) for k in (9, 6)]
    lg = tot[0] / tot[1] if tot[1] else 0
    n = lambda rows, hit: next((k for k, r in enumerate(reversed(rows)) if not hit(r)), len(rows))  # noqa: E731   (in a row, latest first)
    for p in SITE["players"]:
        a, b = sorted(site.get(p["id"], [])), mine.get(p["id"], [])
        P.same(len(a), len(b), f"{p['n']}: games in his log")
        if a and p["nt"]:   # (his page opens the file of his NHL team now)
            P.same(a[0][1], p["nt"], f"{p['n']}: the file his game log is in")
        for x, (d, r, c) in zip(a, b):
            if p["G"]:   # the same columns on both sides: team, opponent, home, start, win, goals against, shots, shutout, minutes, saves
                P.same((x[0], *x[2:]), (d, *r), f"{p['n']}, {d}")
            else:        # team, opponent, home, G, A, PIM, SOG, STP, Hit, Blk, Tk; then Cor (counted) and minutes
                P.same((x[0], *x[2:13], x[14]), (d, *r[:11], r[14]), f"{p['n']}, {d}")
                if c is not None:
                    P.same(x[13], c, f"{p['n']}, {d}: Cor")
        R = [r for d, r, c in b]
        s = ((file.get("gk") if p["G"] else file.get("sk")) or {}).get(p["id"])
        if not s or not R:
            continue
        if p["G"]:
            st = [r for r in R if r[3]]
            sv = lambda r: r[9] / r[6] if r[6] else 0  # noqa: E731
            good = lambda r: bool(r[6]) and (sv(r) >= lg - 1e-9 or (r[6] <= 20 and sv(r) >= 0.885))  # noqa: E731
            P.same(s[:8], [len(st), sum(map(good, st)), sum(1 for r in st if r[6] and sv(r) < 0.85), n(st, lambda r: r[4]), len(st[-5:]), sum(map(good, st[-5:])), sum(r[6] for r in st[-5:]), sum(r[5] for r in st[-5:])], f"{p['n']}'s starts, quality starts and win streak")
        else:
            k = n(R, lambda r: r[3] + r[4] > 0)
            run = [r for r in R[len(R) - k:]]
            best = max(len(x) for x in re.findall("x*", "".join("x" if r[3] + r[4] else "." for r in R)))
            P.same(s[:8], [len(R), k, sum(r[3] for r in run), sum(r[4] for r in run), n(R, lambda r: r[3] > 0), n(R, lambda r: not r[3]), n(R, lambda r: not r[3] + r[4]), best], f"{p['n']}'s point streak, goals and assists in it, goal streak, goal and point droughts, longest point streak")
        P.same(s[8], (day(b[-1][0]) - day(file["day0"])).days, f"{p['n']}'s latest game")
    # the best day of a team: the locked lineup's games of one night
    bio = {p["id"].strip("*"): (p["nhl"], p["pos"]) for p in SITE["players"]}
    line, cur = [], SNAP.get("current") or {}
    span = [(w["n"], w["from"], w["to"], w["active"]) for w in once(rebuild)]
    span += [(w["n"], w["start"], min(w["end"], end), cur["active"]) for w in WEEKS if w["n"] == cur.get("period") and w["n"] not in [x[0] for x in span]]
    for wk, d0, d1, act in span:
        for d in DAYS:
            if d0 <= d <= d1:
                line += [(d, t, wk, team_line([i.strip("*") for i in act[t]], d, d, bio)) for t in TEAMS]
    for s in SITE["days"]:
        if s["n"] != len(line):
            P.note(f"the site has {s['n']} team days, the raw files {len(line)}: the best days aren't compared")
            break
        v = [(2 * x["G"] + x["A"] if s["k"] == "GA2" else x[s["k"]], d, t, wk) for d, t, wk, x in line]
        if s["k"] == "Cor" and any(x["est"] for d, t, wk, x in line):
            continue
        top = max(x[0] for x in v)
        P.same((s["best"]["v"], s["ties"], s["sum"]), (top, sum(1 for x in v if x[0] == top), sum(x[0] for x in v)), f"the best team day in {s['k']} (its number, how many days had it, all days added up)")
        P.same((s["best"]["v"], s["best"]["d"], s["best"]["t"], s["best"]["n"]) in v, True, f"the best team day in {s['k']}: {NAME[s['best']['t']]} on {s['best']['d']}")


# ------------------------------------------------------------------------------------------------- the pages as drawn (--pages)
ABBR = {t.get("abbr") or t["code"]: t["code"] for t in CFG["teams"]}
DRAWN = ["standings", "weekly", "cap", "picks", "history", "players", "rivals", "live"] + [f"team/{t}" for t in TEAMS]


def tables(page, *cols):
    """The rows of every table on a page that has these columns: [{column: cell}], a cell = {x: text, b: [team badges], p: [player ids]}."""
    out = []
    for t in SITE["pages"][page]["tables"]:
        head = [re.sub(r" · \$[\d.]+M$", "", h) for h in t["head"]]
        if all(c in head for c in cols):
            out += [{**dict(zip(head, r)), "": r[0]} for r in t["rows"] if len(r) == len(head)]
    return out


def team_of(cell):
    return ABBR.get(cell["b"][0]) if cell["b"] else None


def money(s):
    """"$8.75M" -> (8.75, half a step of the last digit shown): 8.8 stands for anything from 8.75 to 8.85"""
    m = re.search(r"(-?)\$(-?)([\d,]+(?:\.(\d+))?)M", s or "")
    return (float(m[3].replace(",", "")) * (-1 if m[1] or m[2] else 1), 0.5 * 10 ** -len(m[4] or "") + 1e-6) if m else (None, 0)


@part("pages", "the numbers as drawn on the pages")
def pages(P):
    def shown(cell, mine, msg):   # a rounded amount on a page against the exact one
        v, half = money(cell)
        P.same(v if v is None or abs(v - mine) > half else mine, mine, msg)

    def every(page, rows, want=len(TEAMS)):   # a page that changed its columns would otherwise pass unread
        P.same(len(rows) if len(rows) < want else want, want, f"{page}: rows this check could read")
        return rows
    st, text = {r["t"]: r for r in SNAP["standings"]}, {k: x["text"] for k, x in SITE["pages"].items()}
    wlt = lambda r: "{W}-{L}-{T}".format(**r)  # noqa: E731
    pct = lambda r: (r["W"] + r["T"] / 2) / max(1, r["W"] + r["L"] + r["T"])  # noqa: E731
    order = [r["t"] for r in sorted(SNAP["standings"], key=lambda r: r["rank"])]
    names = {p["id"].strip("*"): p["n"] for p in SITE["players"]}
    for x in SITE["errs"]:
        P.same(x, None, "an error while the pages were drawn")
    # Standings, Weekly Report
    if st:
        div, top = {t["code"]: t["div"] for t in SNAP["teams"].values()}, st[order[0]]
        rows = every("Standings", tables("standings", "Team", "W-L-T", "Win%", "GB"))
        P.same([team_of(r["Team"]) for r in rows], order, "Standings: the order of the teams")
        for r in rows:
            s = st[team_of(r["Team"])]
            gb = ((top["W"] - s["W"]) + (s["L"] - top["L"])) / 2
            P.same((r["W-L-T"]["x"], num(r["Win%"]["x"]), 0 if r["GB"]["x"] == "–" else num(r["GB"]["x"]), r["Div"]["x"]), (wlt(s), round(pct(s) + 1e-9, 3), gb, div[s["t"]]), f"Standings: {NAME[s['t']]}'s record, win %, games back and division")
        R = once(results)
        for r in tables("weekly", "Team", "W-L-T", "This week") if R and sum(st[order[0]][k] for k in "WLT") == len(R) * len(CATS) else []:
            t = team_of(r["Team"])
            P.same((r["W-L-T"]["x"], r["This week"]["x"]), (wlt(st[t]), "-".join(map(str, R[-1]["score"][t]))), f"Weekly Report: {NAME[t]}'s record and last week")
    # Contracts & Cap
    C, D = once(contracts), once(dead_cap)

    def owed(t, y):
        pay = sum(v[y] for i, v in C["years"].items() if SNAP["rosters"][i]["gm"] == t and isinstance(v[y], (int, float)) and (y or SNAP["rosters"][i]["slot"] not in ("IR", "M")))
        return pay + sum(v[y] for k, v in D.items() if k[0] == t)

    def own_cap(t, y):
        return SNAP["caps"][t] / 1e6 if y == 0 and t in (SNAP.get("caps") or {}) else CFG["capByYear"][YEARS[y]]
    for r in every("Contracts & Cap", tables("cap", "Team", "Players", YEARS[0])):
        t = team_of(r["Team"])
        P.same(r["Players"]["x"], str(sum(1 for q in SNAP["rosters"].values() if q["gm"] == t)), f"Contracts & Cap: {NAME[t]}'s players")
        for y, lab in enumerate(YEARS):
            if lab in r:
                shown(r[lab]["x"], owed(t, y), f"Contracts & Cap: {NAME[t]}'s committed money in {lab}")
                left = re.search(r"(-?\$[\d.]+M) (left|over)", r[lab]["x"])
                P.same(bool(left), True, f"Contracts & Cap: {NAME[t]}'s space in {lab} is there")
                if left:
                    shown(left[1], (own_cap(t, y) - owed(t, y)) * (1 if left[2] == "left" else -1), f"Contracts & Cap: {NAME[t]}'s space in {lab}")
    dead = {(team_of(r["Team"]), " ".join(plain(r["Player"]["x"]))): [money(r[y[2:]]["x"])[0] or 0 for y in YEARS] for r in tables("cap", "Team", "Player", "Source", YEARS[0][2:])}
    for k in sorted(set(dead) | set(D)):
        near = k in dead and k in D and all(abs(x - y) < 0.0051 for x, y in zip(dead[k], D[k]))
        P.same(D[k] if near else dead.get(k), D.get(k), f"Contracts & Cap: {NAME.get(k[0])}'s penalty for {k[1].title()}")
    # Draft Picks: who owns each
    own = {(x["year"], x["round"], x["orig"]): x["owner"] for x in SNAP["picks"]}
    got = {}
    for r in every("Draft Picks", tables("picks", "Original team")):
        for h, c in r.items():
            m = re.match(r"(\d{4}) R(\d)$", h)
            if m:
                got[int(m[1]), int(m[2]), team_of(r["Original team"])] = team_of(r["Original team"]) if c["x"] == "own" else team_of(c)
    P.same(len(got) or None, len(own) or None, "Draft Picks: how many picks the page has")
    for k in sorted(set(own) & set(got)):
        P.same(got[k], own[k], f"Draft Picks: who has the {k[0]} round {k[1]} pick of {NAME[k[2]]}")
    # Trade History: what each side of each trade received, and the day
    deals = []   # (the date shown, team, its part of the card)
    for c in SITE["pages"]["history"]["cards"]:
        m = re.match(r"([A-Z][a-z]{2} \d+(?:[-–][\w ]+)?, \d{4}) ", c["x"])
        if m:
            body = c["x"].split("Since the trade")[0].split("What became of it")[0]
            cut = sorted((x.start(), CODE[n]) for n in NAME.values() for x in re.finditer(re.escape(n) + " received", body))
            deals += [(m[1], t, body[i:(cut[j + 1][0] if j + 1 < len(cut) else len(body))]) for j, (i, t) in enumerate(cut)]
    nice = lambda d: f"{day(d):%b} {day(d).day}, {day(d).year}"  # noqa: E731
    for d, frm, to, what in once(all_trades)[0]:
        def has(x):
            if what[0] == "pick":
                return (what[1:]) in [(int(a), int(b), CODE.get(c, c)) for a, b, c in re.findall(r"(\d{4}) R(\d) \(([^)]+)\)", x)]
            if what[0] == "cap":
                return any(abs(float(v) - what[1] / 1e6) < 0.006 for v in re.findall(r"Cap space \$([\d.]+)M", x))
            return " ".join(plain(what[1])) in " ".join(plain(x))
        hit = [w for w, t, x in deals if t == to and has(x)]
        day_ok = any(w == nice(d) or re.search(r"\d[-–]", w) for w in hit)   # ("Dec 15–22": seen after a gap in the record)
        P.same(nice(d) if day_ok else ", ".join(hit) or None, nice(d), f"Trade History: {NAME[to]} received {' '.join(map(str, what[1:]))} from {NAME[frm]}")
    # Players: owner, contract, salary and career games of everybody on a team
    seen = set()
    for r in tables("players", "Player", "Owner", "Contract", "Salary", "Career GP"):
        i = r["Player"]["p"][0].strip("*") if r["Player"]["p"] else None
        q = SNAP["rosters"].get(i)
        seen.add(i)
        if not q:
            P.same(team_of(r["Owner"]), None, f"Players: {names.get(i, i)}'s owner")
            continue
        P.same((team_of(r["Owner"]), r["Contract"]["x"]), (q["gm"], q["ct"]), f"Players: {names.get(i, i)}'s owner and contract")
        shown(r["Salary"]["x"], C["years"][i][0] or 0, f"Players: {names.get(i, i)}'s salary")
    P.same(sorted(names.get(i, i) for i in set(SNAP["rosters"]) - seen), [], "Players: rostered players who aren't in the table")
    # Rivalries: the all-play table, a team's share of the categories against each other team over every week
    W = [w for w in once(rebuild) if w["games"]]
    if W and not any(w["cor"] != "pbp" or not_logged(w["from"], w["to"]) or any(x["est"] for x in w["t"].values()) for w in W):
        for r in every("Rivalries", tables("rivals", "Team", *ABBR)):
            a = team_of(r["Team"])
            for ab, b in ABBR.items():
                if a != b:
                    x = [tally(duel(w["v"][a], w["v"][b])) for w in W]
                    v = 100 * sum(q[0] + q[2] / 2 for q in x) / (len(CATS) * len(W))
                    P.same(num(r[ab]["x"]), v, f"Rivalries: {NAME[a]} against {NAME[b]}, % of the categories", 0.5 + 1e-6)
    # Live Scoreboard: every player's week so far
    L = SITE.get("liveWeek") or {}
    # (a final week, from Sunday's last game to the lock on Monday, is shown like the weeks before it: its players' lines come when they're asked for)
    if L.get("to") and not L.get("est") and not L.get("live") and not L.get("final") and L["to"] <= max(DAYS, default="") and not not_logged(L["from"], L["to"]):
        nid = {p["id"]: (p["nhl"], p["pos"]) for p in SITE["players"]}
        rows = tables("live", "Skater", "GP", "Hit") + tables("live", "Goalie", "GP", "SHO")
        for r in rows:
            g, pid = "Goalie" in r, (r.get("Goalie") or r["Skater"])["p"]
            if not pid or not nid.get(pid[0], (None,))[0]:
                continue
            x = sums(nid[pid[0]][0], g, L["from"], L["to"])
            for h, k in {"GP": "GP", **({"W": "W", "GA": "GA", "SA": "SA", "SHO": "SHO"} if g else {c: c for c in ("G", "A", "PIM", "SOG", "STP", "Hit", "Blk", "Tk")}), **({} if g or x["est"] or L.get("cor") != "pbp" else {"Cor*": "Cor", "Cor": "Cor"})}.items():
                if h in r:
                    P.same(num(r[h]["x"]), x[k], f"Live Scoreboard: {names.get(pid[0].strip('*'))}'s {k} this week")
        P.same(bool(rows) or not any(sums(n, g == "G", L["from"], L["to"])["GP"] for n, g in nid.values() if n), True, "Live Scoreboard: the players' lines are there")
    # Teams: the record, the place, the roster and the space at the top of each page
    for t in TEAMS:
        x, pg = text[f"team/{t}"], SITE["pages"][f"team/{t}"]
        if st:
            P.same(wlt(st[t]) in x[:900], True, f"{NAME[t]}'s page has its record, {wlt(st[t])}")
        n = Counter(q["ct"] for q in SNAP["rosters"].values() if q["gm"] == t)
        m = re.search(r"(\d+) players \((\d+) MNR\)", x)
        P.same((int(m[1]), int(m[2])) if m else None, (sum(n.values()), n["MNR"]), f"{NAME[t]}'s page: players, and how many on MNR contracts")
        tile = next((v for l, v, d in pg["tiles"] if l == "Cap space"), None)
        if tile:
            shown(tile, own_cap(t, 0) - owed(t, 0), f"{NAME[t]}'s page: cap space")


# ------------------------------------------------------------------------------------------------- run
def site_facts(*args):
    r = subprocess.run(["node", os.path.join(ROOT, "tools", "test", "facts_site.js"), *args], cwd=ROOT, capture_output=True, timeout=540)
    if r.returncode == 77:
        print("Playwright's browser isn't on this machine: the pages were not read")
        sys.exit(77)
    if r.returncode or not r.stdout:
        raise SystemExit("✗ the site's data could not be read: " + r.stderr.decode()[-600:])
    return json.loads(r.stdout)


def main():
    global SITE
    SITE = site_facts()
    for k in ("standings", "h2h", "players", "history", "trades", "moves", "picks", "penalties", "streaks", "recCats", "highs"):
        SITE[k] = SITE.get(k) or []
    for p in SITE["players"]:   # (what the site leaves out reads as nothing)
        for k in ("nhl", "est", "nt", "fd", "cgp", "ytd", "l14", "s25", "car", "h", "gm", "fs", "ct", "wv", "need"):
            p.setdefault(k, None)
    drawn = "--pages" in sys.argv
    if drawn:
        SITE.update(site_facts("--pages", *DRAWN))
    bad = facts = 0
    for key, what, fn in PARTS:
        if (key == "pages") != drawn or (ARGS and key not in ARGS):
            continue
        P = Part(key, what)
        fn(P)
        facts += P.n
        bad += len(P.bad)
        print(f"{'✗' if P.bad else '✓'} {key}: {what} ({P.n:,} facts" + (f", {len(P.bad)} different)" if P.bad else ")"))
        for x in P.bad[:SHOW]:
            print("    ✗ " + x)
        if len(P.bad) > SHOW:
            print(f"    … and {len(P.bad) - SHOW} more (--all prints them)")
        for x in P.odd[:SHOW]:
            print("    ! " + x)
        if len(P.odd) > SHOW:
            print(f"    … and {len(P.odd) - SHOW} more (--all)")
    print(f"❌ {bad} of {facts:,} facts on the site differ from the raw files" if bad else f"✅ all {facts:,} facts on the site match the raw files")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
