"""The numbers on the site against their sources, worked out again with separate code.

Nothing here comes from tools/build_data.py or assets/js/engine.js: each number is rebuilt from the raw files by its
definition and compared with what the build published in data/*.js.

  season to date, last 14 days   the nightly NHL game logs (raw/<season>/gamelog) and the counted Corsi (raw/<season>/cor)
  last season's totals           the Fantrax exports
  owner, contract, salary, slot  the Fantrax snapshot; contract years from the contract sheet
  dead cap                       half of each year left on a sheet deal whose team no longer has him, or the
                                 commissioner's cap_penalties.csv where it lists him
  weekly history                 that week's locked lineups + the game logs; standings = the official weekly results
  picks, trades, roster moves    the trade exports and the nightly Fantrax log, replayed from the first trade
  schedules                      the league's from the pasted Fantrax schedule; every NHL game on both teams' schedules

Not covered: what the pages work out themselves (check_proj.js, check_trade.js, check_season.js and the others do), and
anything from a model. Offline, a few seconds. Exits 1 on a mismatch. One player's shots or saves off by one is an NHL
stat correction between two fetches: the next build puts it right.

    python tools/test/check_sources.py
"""
import collections
import csv
import datetime as dt
import glob
import json
import os
import re
import sys
import unicodedata
import warnings

import openpyxl

warnings.filterwarnings("ignore")   # openpyxl on the sheet's data validation
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools"))
from team_names import earlier, league_files, old_names  # noqa: E402


def load(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


CFG = load(os.path.join(ROOT, "config", "league.json"))
RAW = os.path.join(ROOT, *CFG["rawFolder"].replace("\\", "/").split("/"))
TEAMS = [t["code"] for t in CFG["teams"]]
count, fails = collections.Counter(), collections.defaultdict(list)


def ck(area, what, site, source, tol=1e-9):
    """One number (or name) on the site against the same one from the source."""
    count[area] += 1
    num = isinstance(site, (int, float)) and isinstance(source, (int, float))
    if (abs(site - source) > tol) if num else site != source:
        fails[area].append(f"{what}: the site has {site}, the source {source}")


def site_data(name):
    """Every DP.<key> = <JSON> in data/<name>.js."""
    with open(os.path.join(ROOT, "data", name + ".js"), encoding="utf-8") as f:
        s = f.read()
    out, dec = {}, json.JSONDecoder()
    for m in re.finditer(r"(?:^|;)\s*DP\.(\w+)=(?=[\[{])", s, re.M):
        out[m.group(1)] = dec.raw_decode(s, m.end())[0]
    return out


def plain(name):
    """A name with no accents, case or punctuation, as the sheet and Fantrax may differ on those."""
    name = re.sub(r"\((?:F|D|G)\)", "", str(name))
    s = "".join(c for c in unicodedata.normalize("NFD", name) if not unicodedata.combining(c))
    return re.sub("[^a-z]", "", s.lower())


D = site_data("league")
P, L, M, NHL = D["players"], D["league"], D["meta"], D["nhl"]
BY = {p["id"].strip("*"): p for p in P}
FULL, NICK = {plain(p["n"]) for p in P}, collections.defaultdict(set)


def nick(name):
    """Matthew and Matt: the first three letters of the first name, and the rest."""
    first, _, rest = re.sub(r"\((?:F|D|G)\)", "", str(name)).strip().partition(" ")
    return plain(first)[:3] + " " + plain(rest)


for p in P:
    NICK[nick(p["n"])].add(plain(p["n"]))


def key_of(name):
    k = plain(name)
    return next(iter(NICK[nick(name)])) if k not in FULL and len(NICK[nick(name)]) == 1 else k


SNAP = load(os.path.join(RAW, "fantrax", "snapshot.json"))
MOVES = load(os.path.join(RAW, "fantrax", "moves.json"))

# ------------------------------------------------------------------ the game logs, by player and day
SK, GK, COR = collections.defaultdict(dict), collections.defaultdict(dict), {}
for path in sorted(glob.glob(os.path.join(RAW, "gamelog", "*.json"))):
    day, doc = os.path.basename(path)[:-5], load(path)
    for i, row in doc["s"].items():
        SK[int(i)][day] = row
    for i, row in doc["g"].items():
        GK[int(i)][day] = row
for path in glob.glob(os.path.join(RAW, "cor", "*.json")):
    day = os.path.basename(path)[:-5]
    for game in load(path).values():
        for i, v in game["pl"].items():
            COR[(int(i), day)] = v
LAST = max((d for rows in SK.values() for d in rows), default="")
SKF = ["GP", "PtD", "G", "A", "PIM", "SOG", "STP", "Hit", "Blk", "Tk", "Cor"]


def skater(pid, dman, lo, hi):
    t = dict.fromkeys(SKF, 0)
    for d, r in SK.get(pid, {}).items():
        if lo <= d <= hi:
            t["GP"] += 1
            for k, v in zip(["G", "A", "PIM", "SOG", "STP", "Hit", "Blk", "Tk"], r[3:11]):
                t[k] += v
            t["PtD"] += r[3] + r[4] if dman else 0
            t["Cor"] = None if t["Cor"] is None or (pid, d) not in COR else t["Cor"] + COR[(pid, d)]
    return t


def goalie(pid, lo, hi):
    t = dict.fromkeys(["GP", "W", "GA", "SA", "SHO", "TOI", "SV"], 0)
    for d, r in GK.get(pid, {}).items():
        if lo <= d <= hi:
            t["GP"] += 1
            for k, v in zip(["W", "GA", "SA", "SHO", "TOI", "SV"], r[4:10]):
                t[k] += v
    return t


# ------------------------------------------------------------------ season to date and the last 14 days
START = M["weeks"][0]["start"]
DAY0 = dt.date.fromisoformat(START)
# the season line runs through the last day of the "last 14 days" window: the day before the build, or that night once
# its games are final
form = L.get("form") or {"from": START, "to": LAST}
last_i, upto = ((dt.date.fromisoformat(d) - DAY0).days if d else -1 for d in (LAST, form["to"]))
# teams that played after the last night in the logs and up to then: the season line already has that game
late = {t for t, g in NHL["sched"].items() for x in g if last_i < x[0] <= upto}
for p in P:
    pid, g = p.get("nhl"), p["pos"] == "G"
    if not pid or p.get("nt") in late:
        continue
    spans = [("ytd", START, LAST)] + ([("l14", form["from"], form["to"])] if upto == last_i or not late else [])
    for key, lo, hi in spans:
        site = p.get(key)
        t = goalie(pid, lo, hi) if g else skater(pid, p["pos"] == "D", lo, hi)
        # a refresh while that night's games are on (0:17 AM Eastern, out West): the logs have the night, the season line has it
        # for the games the NHL has counted by then. Without that game or with it, but then every number (2026-12-22)
        if key == "ytd" and last_i > upto and t["GP"] == (site or [0])[0] + 1:
            t = goalie(pid, lo, form["to"]) if g else skater(pid, p["pos"] == "D", lo, form["to"])
        what = f"{p['n']} {'season to date' if key == 'ytd' else 'last 14 days'}"
        if not site or not t["GP"]:
            ck("stats", what + " GP", site[0] if site else 0, t["GP"])
        elif g:
            want = [t["GP"], t["W"], t["GA"] * 60 / t["TOI"], t["SV"] / t["SA"] if t["SA"] else 0, t["SHO"]]
            for lab, a, b, tol in zip(["GP", "W", "GAA", "SV%", "SHO"], site, want, [0, 0, .004, .00006, 0]):
                ck("stats", f"{what} {lab}", a, b, tol)
        else:
            for lab, a in zip(SKF, site):
                if t[lab] is None:   # a game whose Corsi couldn't be counted is an estimate on the site
                    continue
                ck("stats", f"{what} {lab}", a, t[lab], .051 if lab == "Cor" else .001)

# ------------------------------------------------------------------ last season, from the Fantrax exports
for path in glob.glob(os.path.join(RAW, "Fantrax-Players-*_Official*.csv")):
    with open(path, encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            p = BY.get(r["ID"].strip("*"))
            if not p:
                continue
            cols = ["GP", "W", "GAA", "SV%", "SHO"] if "W" in r else ["GP", "Pt-D", "G", "A", "PIM", "SOG", "STP", "Hit", "Blk", "Tk", "Cor"]
            if (p["pos"] == "G") == ("W" in r):
                for c, a in zip(cols, p["s25"]):
                    ck("last season", f"{p['n']} {c}", a, float((r[c] or "0").replace(",", "")), .001)

# ------------------------------------------------------------------ rosters and contracts
for i, r in SNAP["rosters"].items():
    p = BY.get(i)
    if not p:
        fails["rosters"].append(f"{SNAP['names'].get(i, i)} is on a Fantrax roster and not on the site")
        continue
    for lab, a, b in (("team", p["gm"], r["gm"]), ("contract", p["ct"], r["ct"]), ("salary", p["sal"], r["sal"]), ("slot", p.get("fs"), r["slot"])):
        ck("rosters", f"{p['n']} {lab}", a, b)
for i, p in BY.items():
    if p["gm"]:
        ck("rosters", f"{p['n']} is on a Fantrax roster", True, i in SNAP["rosters"])

sheet_path = [f for f in glob.glob(os.path.join(RAW, "Contract Sheet*.xlsx")) if not os.path.basename(f).startswith("~")][0]
wb = openpyxl.load_workbook(sheet_path, data_only=True)
SHEET = [r for r in list(wb["Contract Sheet"].iter_rows(values_only=True))[1:] if r[0]]
rows_of = collections.defaultdict(list)
for r in SHEET:
    rows_of[key_of(r[0])].append(r)
for p in P:
    rows = [r for r in rows_of[plain(p["n"])] if (r[2] == "G") == (p["pos"] == "G")]
    # one deal on the sheet, the same one Fantrax has him on
    if p["gm"] and len(rows) == 1 and rows[0][6] == p["ct"] and rows[0][5] == p["sal"]:
        for k, (a, b) in enumerate(zip((p.get("c") or {}).get("y") or [None] * 7, rows[0][11:18])):
            ck("contracts", f"{p['n']} {M['years'][k]}", a, b, .0005)

# ------------------------------------------------------------------ dead cap
old_name = {**old_names(CFG, RAW), **{t["name"]: t["code"] for t in CFG["teams"]}, **{t: t for t in TEAMS}}
dead = {}
have = collections.defaultdict(set)   # what each name is on now: team, contract type, salary
for i, r in SNAP["rosters"].items():
    if i in BY:
        have[plain(BY[i]["n"])].add((r["gm"], r["ct"], r["sal"]))
unsure = set()
for r in SHEET:
    key, ct, sal = key_of(r[0]), r[6], r[5]
    if not r[3] or ct not in CFG["deadCapContracts"]:
        continue
    his = lambda x: any(c == x[6] and abs(s - x[5]) < 1 for _, c, s in have[key])
    if his(r):
        continue   # his deal, on the sheet's team or traded with it
    if len(rows_of[key]) == 1 and any(g == r[3] for g, _, _ in have[key]):
        continue   # still there
    if len(rows_of[key]) > 1 and not any(his(x) for x in rows_of[key]):
        unsure.add(key)   # none of his rows is what Fantrax has him on: this check can't tell which is the older one
        continue
    dead[(old_name.get(r[3], r[3]), key)] = [v * CFG["deadCapPct"] if isinstance(v, (int, float)) else 0 for v in r[11:18]]
pen_path = league_files(RAW).get("cap_penalties.csv", "")
if os.path.exists(pen_path):
    with open(pen_path, encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            if r.get("team") and r.get("player"):
                dead[(old_name.get(r["team"], r["team"]), key_of(r["player"]))] = [float(r.get(y) or 0) for y in M["years"]]
site_dead = {(x["gm"], key_of(x["n"])): x["amt"] for x in L["penalties"]}
logged = {(m["from"], plain(BY[m["id"]]["n"])) for m in MOVES if m["type"] == "drop" and m["id"] in BY and m.get("ct") in CFG["deadCapContracts"]}
for k in sorted(set(dead) | set(site_dead)):
    if k not in dead and (k in logged or k[1] in unsure):
        continue   # a deal that was never on the sheet, dropped in the nightly log
    for y, a, b in zip(M["years"], site_dead.get(k, [0] * 7), dead.get(k, [0] * 7)):
        ck("dead cap", f"{k[0]}, {k[1]} {y}", a, b, .0006)

# ------------------------------------------------------------------ weekly history
CATS = ["PtD", "G", "A", "GA2", "PIM", "SOG", "STP", "Hit", "Blk", "Tk", "Cor", "W", "GAA", "SV", "SHO"]
weeks = {w["n"]: w for w in M["weeks"]}
hist, week_tot = {h["n"]: h for h in L["hist"]}, {}
for n, h in hist.items():
    path = os.path.join(RAW, "weekly", f"week_{n:02d}.json")
    if n not in weeks or not os.path.exists(path):
        continue
    lo, hi, raw = weeks[n]["start"], weeks[n]["end"], load(path)
    for t in TEAMS:
        tot = collections.Counter()
        for i in raw["teams"][t]["active"]:
            p = BY.get(i.strip("*"))
            if not p:
                fails["weekly history"].append(f"week {n}, {t}: {i} was started and isn't on the site")
            elif p["pos"] == "G":
                x = goalie(p["nhl"], lo, hi)
                tot.update({"GGP": x["GP"], "GTOI": x["TOI"], "SVS": x["SV"], **{k: x[k] for k in ("W", "GA", "SA", "SHO")}})
            else:
                x = skater(p.get("nhl"), p["pos"] == "D", lo, hi)
                tot.update({"SGP": x["GP"], "GA2": 2 * x["G"] + x["A"], "Cor": x["Cor"] or 0, "est": x["Cor"] is None,
                            **{k: x[k] for k in ("PtD", "G", "A", "PIM", "SOG", "STP", "Hit", "Blk", "Tk")}})
        for k in CATS[:12] + ["GA", "SA", "SHO", "GGP", "SGP"]:
            if k != "Cor" or not tot["est"]:
                ck("weekly history", f"week {n}, {t} {k}", h["teams"][t][k], tot[k], .011)
        week_tot[(n, t)] = [tot[k] for k in CATS[:12]] + [tot["GA"] * 60 / tot["GTOI"] if tot["GTOI"] else None, tot["SVS"] / tot["SA"] if tot["SA"] else None, tot["SHO"]], tot["GGP"]


def result(a, b):
    """Category wins, losses and ties: a team under the goalie minimum loses GAA and SV%."""
    (x, gx), (y, gy) = a, b
    w = ls = 0
    for i, c in enumerate(CATS):
        if c in ("GAA", "SV") and min(gx, gy) < CFG["goalieMinGP"]:
            s = 0 if max(gx, gy) < CFG["goalieMinGP"] else 1 if gx > gy else -1
            both = max(gx, gy) < CFG["goalieMinGP"]
            w, ls = w + (s > 0), ls + (s < 0 or both)
        elif x[i] is not None and y[i] is not None and abs(x[i] - y[i]) > 1e-9:
            up = (x[i] < y[i]) if c == "GAA" else x[i] > y[i]
            w, ls = w + up, ls + (not up)
    return [w, ls, len(CATS) - w - ls]


h2h, wk = [], None
name = {t["name"]: t["code"] for t in CFG["teams"]}
with open(os.path.join(RAW, "h2h_schedule_fantrax.txt"), encoding="utf-8") as f:
    for line in f:
        m = re.match(r"Scoring Period (\d+)", line)
        wk = int(m.group(1)) if m else wk
        m = re.match(r"(.+) vs (.+)$", line.strip())
        if m and m.group(1).strip() in name and m.group(2).strip() in name:
            h2h.append((wk, *sorted((name[m.group(1).strip()], name[m.group(2).strip()]))))
ck("schedules", "the league schedule", sorted((a, *sorted((b, c))) for a, b, c in M["h2h"]), sorted(h2h))

rec, games, off = {t: [0, 0, 0] for t in TEAMS}, 0, []
for n, x, y in h2h:
    fx = (L.get("fxWeeks") or {}).get(str(n))
    if n not in hist or not fx or x not in fx or (n, x) not in week_tot:
        continue
    games += 1
    for t in (x, y):
        rec[t] = [a + b for a, b in zip(rec[t], fx[t])]
    if fx[x] != result(week_tot[(n, x)], week_tot[(n, y)]):
        off.append(f"week {n} {x} v {y}")
# Fantrax's own totals differ now and then (a stat correction, a lineup swap), and the site then goes by Fantrax
ck("weekly history", f"matchups that agree with Fantrax's result: at least 90% ({games - len(off)} of {games}; not {off[:6]})", len(off) <= .1 * games, True)
done = sum(1 for n in weeks if n in hist and n <= max((a for a, _, _ in h2h), default=0))
if games == done * len(TEAMS) // 2:
    for s in L["standings"]:
        for k, v in zip("WLT", rec[s["t"]]):
            ck("weekly history", f"{s['t']} standings {k}", s[k], v)

# ------------------------------------------------------------------ picks, trades, moves
PICK = re.compile(r"(\d{4}) Draft Pick, Round (\d) \((.+)\)")
csv_rows = set()
for path in [p for n, p in league_files(RAW).items() if n.startswith("trades") and n.endswith(".csv")]:
    with open(path, encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            when = dt.datetime.strptime(re.sub(r"^\w+ ", "", r["Date (EDT)"]), "%b %d, %Y, %I:%M%p")
            csv_rows.add((when, old_name[r["From"]], old_name[r["To"]], r["Player"]))
pk = {(q["year"], q["round"], q["orig"]): q["owner"] for q in L["picks"]}
own = {k: k[2] for k in pk}
shown = collections.Counter()
for t in L["trades"]:
    for q in t["moves"]:
        what = (q["year"], q["round"], q["orig"]) if q["kind"] == "pick" else plain(q["label"])
        shown[(t["date"], q["from"], q["to"], what)] += 1
for when, a, b, label in sorted(csv_rows):
    m = PICK.match(label)
    what = (int(m.group(1)), int(m.group(2)), old_name[m.group(3)]) if m else plain(label)
    ck("picks and trades", f"{when.date()} {a} to {b}, {label}: times on the site", shown[(when.date().isoformat(), a, b, what)], 1)
    if m and what in own:
        own[what] = b
before = [os.path.join(d, "fantrax", "moves.json") for d in reversed(earlier(RAW))]   # (used picks: the seasons before)
for m in [m for f in before if os.path.exists(f) for m in load(f)] + MOVES:
    if m["type"] == "pick" and (m["year"], m["round"], m["orig"]) in own:
        own[(m["year"], m["round"], m["orig"])] = m["to"]
fx_picks = {(q["year"], q["round"], q["orig"]): q["owner"] for q in SNAP["picks"]}
for k, v in own.items():   # Fantrax decides who has a future pick; past drafts come from the trades
    ck("picks and trades", f"{k[0]} round {k[1]} ({k[2]})", pk[k], fx_picks.get(k, v))
held = {i: r["gm"] for i, r in SNAP["rosters"].items()}
for i, m in {m["id"]: m for m in MOVES if m["type"] in ("add", "drop", "move")}.items():   # his latest move
    ck("picks and trades", f"{BY[i]['n'] if i in BY else i}: team after his last logged move", held.get(i), m.get("to") if m["type"] != "drop" else None)

# ------------------------------------------------------------------ the NHL schedule: every game on both teams' lists
sched = {t: {(x[0], x[1]): x[2] for x in g} for t, g in NHL["sched"].items()}
for t, g in sched.items():
    ck("schedules", f"{t} games", len(NHL["sched"][t]), M["nhlGames"])
    for (d, o), home in g.items():
        ck("schedules", f"{t} v {o} on day {d}: home team", sched.get(o, {}).get((d, t)), 0 if home else 1)

total, bad = sum(count.values()), sum(len(v) for v in fails.values())
for area, n in count.items():
    print(f"  {area}: {n:,} compared, {len(fails[area])} wrong")
for area, v in fails.items():
    for x in v[:15]:
        print(f"FAIL {area}: {x}")
    if len(v) > 15:
        print(f"     and {len(v) - 15} more")
print(f"{total - bad:,}/{total:,} numbers agree with their source")
sys.exit(1 if bad else 0)
