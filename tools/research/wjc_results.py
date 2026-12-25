"""World Juniors scores and playoff pairings, from NHL.com's "schedule, results" story for the tournament.

tools/research/wjc.json holds the schedule as announced. What it can't know is how the games ended and who meets whom in
the quarterfinals, semifinals and medal games. NHL.com keeps one story up to date with exactly that, in plain lines:

    **Dec. 26**                                      a day
    Canada 7, Czechia 5   /   Canada 2, Latvia 1 (OT)     a result
    Quarterfinal 3: Finland 4, United States 3 (OT)       a playoff result
    Quarterfinal 1: Sweden vs. Latvia, Rogers Place, 3:30 p.m. ET     a pairing, once it is known

    python tools/research/wjc_results.py             the nightly, before the build. Does nothing outside the tournament
    python tools/research/wjc_results.py --file=story.json [--now=2027-01-03T05:00Z] [--dry]      a saved story
    python tools/research/wjc_results.py --live=wjc.json             the live scoreboard's job, between two nightlies (below)

Stores raw/<season>/wjc/results.json: {"at", "src", "games": {"<day> CAN CZE": {"s": [7, 5], "x": "OT" or "SO"}},
"playoffs": {"Quarterfinal 1": {"a", "b", "s", "x", "t"}}}. What was read once stays when the story can't be read, is
rewritten or loses a line; a line that changed replaces the old one.

live(path): the same day's scores for the site. The live scoreboard's job (wjc_refresh() in tools/scoreboard.py) starts it at most
every 15 minutes. It reads the story only when a game can be over whose score isn't on file, or a pairing is due, and keeps
what it read in `path` (as above, plus "start", the tournament's first day). The page lays it over the nightly's games
(DP.wjcLive in assets/js/pages-wjcday.js).

apply(W) puts it into the tournament's games: "s" (a's goals, b's goals) and "x" on every game that is over, "a" and "b" on
the playoff games. tools/build_data.py (data/research.js) and wjc_log.py use it. Countries typed into wjc.json by hand win.
Test: tools/test/check_wjcresults.py (last year's story as it ended, this year's as it stood before the first game).
"""
import copy
import datetime as dt
import html
import json
import os
import re
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
WJC = os.path.join(HERE, "wjc.json")
FEED = "https://forge-dapi.d3.nhle.com/v2/content/en-us/stories/"
STARTED = dt.timedelta(hours=1.5)   # no game is over sooner: a score before that is a slip in the story
OVER = dt.timedelta(hours=2)        # live: from here on the story can have a game's score ...
MISSED = dt.timedelta(hours=18)     # ... and from here on it's the nightly's to find
TEAM = {"canada": "CAN", "united states": "USA", "usa": "USA", "u.s.": "USA", "sweden": "SWE", "finland": "FIN", "czechia": "CZE",
        "czech republic": "CZE", "slovakia": "SVK", "germany": "DEU", "switzerland": "CHE", "latvia": "LVA", "norway": "NOR",
        "denmark": "DNK", "austria": "AUT", "kazakhstan": "KAZ", "belarus": "BLR", "russia": "RUS", "slovenia": "SVN",
        "france": "FRA", "hungary": "HUN", "poland": "POL", "ukraine": "UKR", "italy": "ITA", "great britain": "GBR"}
MONTH = {"dec": 12, "jan": 1}
T = "(" + "|".join(re.escape(t) for t in sorted(TEAM, key=len, reverse=True)) + ")"
LABEL = r"(?:([A-Za-z][A-Za-z' -]*?(?:game|final|semifinal|quarterfinal)s?(?: \d)?)\s*[:,]\s*)?"
RESULT = re.compile(rf"^{LABEL}{T}\s+(\d{{1,2}})\s*,\s*{T}\s+(\d{{1,2}})(?!\d)\s*(?:\(([^)]*)\))?", re.I)
PAIR = re.compile(rf"^{LABEL}{T}\s+(?:vs\.?|at)\s+{T}(?![a-z])", re.I)
TIME = re.compile(r"(\d{1,2})(?::(\d\d))?\s*([ap])\.?m\.?", re.I)
DAY = re.compile(r"^(?:[A-Za-z]+day,? )?(Dec|Jan)[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?(?: *\(.*\))?:?$", re.I)


def folder():
    with open(os.path.join(ROOT, "config", "league.json"), encoding="utf-8") as f:
        raw = json.load(f).get("rawFolder", "raw/2026-27")
    return os.path.join(ROOT, *raw.split("/"), "wjc")


def slug(W):
    return W.get("resultsStory") or f"world-junior-championship-{W['end'][:4]}-schedule-results-television-tv"


def slot(label):
    """A playoff game's name as the schedule has it: 'Bronze medal game' is the Third-place game."""
    s = re.sub(r"\s+", " ", str(label or "")).strip().lower()
    m = re.match(r"(quarter|semi)-?finals? ?#?(\d)$", s)
    if m:
        return f"{m.group(1)}final {m.group(2)}"
    if re.match(r"(third.place|bronze)", s):
        return "third-place game"
    if re.match(r"(championship|gold|final$)", s):
        return "championship game"
    return "relegation game" if s.startswith("relegation") else s


def lines(story):
    """The story's text, a line at a time, without its markup."""
    for p in story.get("parts") or []:
        c = p.get("content")
        if not isinstance(c, str):
            continue
        c = re.sub(r"<[^>]*>", "", html.unescape(c))
        c = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", c)
        for ln in c.split("\n"):
            yield re.sub(r"\s+", " ", re.sub(r"[*#>_]+", "", ln)).strip()


def start(g):
    """A game's start: the schedule's times are Eastern, and late December is EST."""
    return dt.datetime.fromisoformat(f"{g['d']}T{g['t']}:00").replace(tzinfo=dt.timezone(dt.timedelta(hours=-5)))


def parse(story, W, now):
    """({"games", "playoffs"} as stored, [what was left out and why])."""
    out, notes, day = {"games": {}, "playoffs": {}}, [], None
    group = {(g["d"], frozenset((g["a"], g["b"]))): g for g in W.get("games") or []}
    po = W.get("playoffs") or []
    for ln in lines(story):
        m = DAY.match(ln)
        if m:
            mon = MONTH[m.group(1).lower()]
            day = f"{W['start' if mon == 12 else 'end'][:4]}-{mon:02d}-{int(m.group(2)):02d}"
            continue
        r, p = RESULT.match(ln), None
        if not r:
            p = PAIR.match(ln)
        if not (r or p) or not day:
            continue
        lab, a, b = (r.group(1), r.group(2), r.group(4)) if r else p.groups()
        a, b = TEAM[a.lower()], TEAM[b.lower()]
        if a == b:
            notes.append(f"{ln!r}: one country twice")
            continue
        g = None if lab else group.get((day, frozenset((a, b))))
        tm = TIME.search(ln)
        hhmm = f"{int(tm.group(1)) % 12 + (12 if tm.group(3).lower() == 'p' else 0):02d}:{tm.group(2) or '00'}" if tm and p else None
        if g is None:
            on = [x for x in po if x["d"] == day]
            hit = [x for x in on if lab and slot(x["g"]) == slot(lab)] or [x for x in on if hhmm and x["t"] == hhmm] or (on if len(on) == 1 else [])
            if len(hit) != 1:
                if r or lab or on:
                    notes.append(f"{ln!r} on {day}: no such game in the schedule")
                continue
            g = hit[0]
        e = {}
        if r:
            sa, sb, how = int(r.group(3)), int(r.group(5)), (r.group(6) or "").upper()
            if sa == sb or max(sa, sb) > 30 or now < start(g) + STARTED:
                notes.append(f"{ln!r} on {day}: not a final score")
                continue
            e = {"s": [sa, sb]}
            if "SO" in how or "SHOOT" in how:
                e["x"] = "SO"
            elif "OT" in how or "OVER" in how:
                e["x"] = "OT"
        if "g" in g:
            e.update(a=a, b=b)
            if hhmm and "10:00" <= hhmm <= "23:00" and hhmm != g["t"]:
                e["t"] = hhmm
            out["playoffs"][g["g"]] = e
        elif r:
            if g["a"] != a:
                e["s"].reverse()
            out["games"][f"{g['d']} {g['a']} {g['b']}"] = e
    # nobody plays twice in one round: two games of a round with the same country are a slip, and neither is used
    for kind in ("Quarterfinal", "Semifinal"):
        names = [n for n in out["playoffs"] if n.startswith(kind)]
        seen = [c for n in names for c in (out["playoffs"][n]["a"], out["playoffs"][n]["b"])]
        for n in names:
            x = out["playoffs"][n]
            if seen.count(x["a"]) > 1 or seen.count(x["b"]) > 1:
                notes.append(f"{n}: {x['a']} and {x['b']}, a country is in two games of the round")
                del out["playoffs"][n]
    return out, notes


def merge(old, new):
    """What was known and what is new. A playoff game whose countries changed starts again."""
    out = {"games": dict((old or {}).get("games") or {}), "playoffs": dict((old or {}).get("playoffs") or {})}
    out["games"].update(new["games"])
    for n, x in new["playoffs"].items():
        was = out["playoffs"].get(n) or {}
        if "s" not in x and {was.get("a"), was.get("b")} == {x["a"], x["b"]}:   # the score is known, the line lost it
            x = {**x, **was}
        elif "t" not in x and was.get("t"):   # (a result's line has no time any more)
            x = {**x, "t": was["t"]}
        out["playoffs"][n] = x
    return out


def stored():
    try:
        with open(os.path.join(folder(), "results.json"), encoding="utf-8") as f:
            R = json.load(f)
        return R if isinstance(R, dict) else None
    except (OSError, ValueError):
        return None


def apply(W, R=None):
    """The tournament with its results in it (W itself is changed and returned)."""
    R = stored() if R is None else R
    if not W or not R:
        return W
    try:
        for g in W.get("games") or []:
            x = (R.get("games") or {}).get(f"{g['d']} {g['a']} {g['b']}")
            if x and x.get("s"):
                g.update({k: x[k] for k in ("s", "x") if k in x})
        for g in W.get("playoffs") or []:
            x = (R.get("playoffs") or {}).get(g["g"])
            if not x or not g["d"].startswith(W["end"][:4]):
                continue
            if g.get("a") and g.get("b"):
                if {g["a"], g["b"]} != {x["a"], x["b"]}:
                    print(f"  ! World Juniors: {g['g']} is typed in as {g['a']} and {g['b']}, NHL.com has {x['a']} and {x['b']}; the typed one is used")
                    continue
                if x.get("s"):
                    g["s"] = x["s"] if g["a"] == x["a"] else x["s"][::-1]
            else:
                g.update({k: x[k] for k in ("a", "b", "s", "t") if k in x})
            if x.get("s") and x.get("x"):
                g["x"] = x["x"]
    except (KeyError, TypeError, AttributeError) as e:
        print(f"  ! World Juniors results not used: {type(e).__name__} {e}")
    return W


def fetch(W, timeout):
    req = urllib.request.Request(FEED + slug(W), headers={"User-Agent": "Mozilla/5.0 (fantasy league site, nightly build)", "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())


def on(W, now):
    """Is the tournament being played? From its first day to the night after its last (4 AM Eastern)."""
    return W["start"] <= str((now.astimezone(dt.timezone.utc) - dt.timedelta(hours=9)).date()) <= W["end"]


def due(W, R, now):
    """Can the story have something R doesn't: the score of a game that can be over, or who meets whom in the next round?"""
    A = apply(copy.deepcopy(W), R)
    new = lambda g: OVER <= now - start(g) <= MISSED
    games, to_come = A["games"] + A["playoffs"], [g["d"] for g in A["playoffs"] if not (g.get("a") and g.get("b"))]
    before = [g for g in games if to_come and g["d"] < min(to_come)]
    return any(new(g) and not g.get("s") for g in games) or bool(before) and new(max(before, key=start))


def live(path, W, now, read):
    """Writes `path` when read() (the story) has something new; True when it did."""
    if not on(W, now):
        return False
    try:
        with open(path, encoding="utf-8") as f:
            old = json.load(f)
        old = {k: old[k] for k in ("games", "playoffs")} if old["start"] == W["start"] else None
    except (OSError, ValueError, KeyError, TypeError):
        old = None
    known = merge(stored(), old or {"games": {}, "playoffs": {}})
    if not due(W, known, now):
        return False
    new = parse(read(), W, now)[0]
    if merge(known, new) == known:
        return False
    R = merge(old, new)
    rec = {"at": now.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "start": W["start"], "src": "https://www.nhl.com/news/" + slug(W), **R}
    with open(path + ".tmp", "w", encoding="utf-8") as f:
        json.dump(rec, f, separators=(",", ":"), sort_keys=True)
    os.replace(path + ".tmp", path)
    return True


def main(argv):
    opt = dict(a[2:].split("=", 1) if "=" in a else (a[2:], "1") for a in argv if a.startswith("--"))
    with open(WJC, encoding="utf-8") as f:
        W = json.load(f)
    now = dt.datetime.fromisoformat(opt["now"].replace("Z", "+00:00")) if opt.get("now") else dt.datetime.now(dt.timezone.utc)
    lo, hi = dt.date.fromisoformat(W["start"]), dt.date.fromisoformat(W["end"]) + dt.timedelta(days=4)
    def read(timeout=30):
        if opt.get("file"):
            with open(opt["file"], encoding="utf-8") as f:
                return json.load(f)
        return fetch(W, timeout)

    if opt.get("live"):
        live(opt["live"], W, now, lambda: read(5))
        return
    if not lo <= now.date() <= hi:
        print(f"World Juniors results: the tournament isn't on ({W['start']} to {W['end']}), nothing to do")
        return
    story = read()
    new, notes = parse(story, W, now)
    for x in notes:
        print("  ! World Juniors results, left out:", x)
    old = stored()
    R = merge(old, new)
    done = [g for g in W["games"] + W["playoffs"] if now >= start(g) + dt.timedelta(hours=4)]
    known = sum("s" in x for x in list(R["games"].values()) + list(R["playoffs"].values()))
    print(f"World Juniors results: {known} of {len(done)} finished games, {len(R['playoffs'])} of {len(W['playoffs'])} playoff pairings"
          f" (NHL.com, updated {str(story.get('lastUpdatedDate'))[:16]}Z)")
    if known < len(done) - 4:   # a day behind is normal, more isn't
        print("::warning title=World Juniors results::NHL.com's results story has fewer scores than games played. Its lines may have changed: see tools/research/wjc_results.py")
    if opt.get("dry") or (old and {k: old.get(k) for k in ("games", "playoffs")} == R) or not (R["games"] or R["playoffs"]):
        return
    os.makedirs(folder(), exist_ok=True)
    rec = {"at": now.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "src": "https://www.nhl.com/news/" + slug(W), **R}
    path = os.path.join(folder(), "results.json")
    with open(path + ".tmp", "w", encoding="utf-8") as f:
        f.write(json.dumps(rec, ensure_ascii=False, indent=1, sort_keys=True) + "\n")
    os.replace(path + ".tmp", path)


if __name__ == "__main__":
    main(sys.argv[1:])
