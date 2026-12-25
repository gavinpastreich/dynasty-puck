"""A made-up World Juniors for tests: the real rosters, schedule and nightly publisher (tools/research/wjc_log.py), with
invented games. Never written anywhere near data/ or raw/: the logs go to stdout for tools/test/wjcday_check.js.

    python tools/test/wjc_fake.py '{"name": ["2026-12-27T10:17", ...UTC times of the nightly runs]}'  -> {"name": data/wjclog.js text}
"""
import datetime as dt
import json
import os
import random
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.environ.get("WJC_LOG_DIR") or os.path.join(ROOT, "tools", "research"))
import wjc_log as L  # noqa: E402

W = json.load(open(os.path.join(ROOT, "tools", "research", "wjc.json"), encoding="utf-8"))
# as it was before the first game: playoff teams typed into the file by hand would play twice a day here
for _g in W["playoffs"]:
    for _k in ("a", "b", "s", "x"):
        _g.pop(_k, None)
SEASON = L.API.SEASON
NAME = {}
for k, v in L.TEAM.items():
    NAME.setdefault(v, "USA" if v == "USA" else k.title())


def people():
    """{country: [(nhl id, is a goalie)]} of the site's players named to a roster."""
    import unicodedata
    norm = lambda x: re.sub(r"[^a-z]", "", unicodedata.normalize("NFKD", x).encode("ascii", "ignore").decode().lower())
    src = open(os.path.join(ROOT, "data", "league.js"), encoding="utf-8").read()
    ps = json.loads(re.search(r"DP\.players=(\[.*?\]);\n", src, re.S).group(1))
    src = open(os.path.join(ROOT, "data", "prospects.js"), encoding="utf-8").read()
    for k, v in json.loads(re.search(r"DP\.prospects=(\{.*?\});\n", src, re.S).group(1)).items():
        ps += v if re.match(r"draft\d", k) and isinstance(v, list) else []
    by = {norm(p["n"]): p for p in ps if p.get("nhl") and (p.get("dob") or "") >= f"{W['born']}-01-01"}
    out = {}
    for c, names in W["rosters"].items():
        got = [by.get(norm(W.get("aliases", {}).get(n, n))) for n in names]
        out[c] = [(int(p["nhl"]), p.get("pos") == "G") for p in got if p]
    return out


def play():
    """{date: {nhl id: page as it stands after that day's games}}: every country's games, and made-up playoff pairings."""
    rnd, ps, T, out = random.Random(2027), people(), {}, {}
    pairs = [("NOR", "DEU"), ("CAN", "SVK"), ("SWE", "CHE"), ("USA", "LVA"), ("CZE", "FIN"), ("CAN", "SWE"), ("USA", "CZE"), ("SWE", "CZE"), ("CAN", "USA")]
    games = [(d, a, b) for d, _, a, b in L.schedule(W) if a] + [(p["d"], *x) for p, x in zip(W["playoffs"], pairs)]
    poisson = lambda m: sum(rnd.random() < m / 6 for _ in range(6))
    for d in sorted({g[0] for g in games}):
        for _, a, b in [g for g in games if g[0] == d]:
            win = rnd.choice((a, b))
            for c in (a, b):
                gk = [p for p, g in ps[c] if g]
                start = rnd.choice(gk) if gk and rnd.random() < 0.7 else None
                for p, g in ps[c]:
                    t = T.setdefault(p, {"c": c, "G": g, "gp": 0, "g": 0, "a": 0, "pim": 0, "pm": 0, "w": 0, "ga": 0, "sa": 0, "so": 0, "min": 0})
                    if g and p == start:
                        ga = 0 if c == win and rnd.random() < 0.2 else poisson(2) if c == win else 2 + poisson(2)
                        for k, v in (("gp", 1), ("w", c == win), ("ga", ga), ("sa", ga + rnd.randint(17, 33)), ("so", ga == 0), ("min", 60)):
                            t[k] += v
                    elif not g and rnd.random() < 0.93:
                        for k, v in (("gp", 1), ("g", poisson(0.35)), ("a", poisson(0.5)), ("pim", 2 * poisson(0.25)), ("pm", rnd.randint(-2, 2))):
                            t[k] += v
        out[d] = {p: page(t) for p, t in T.items()}
    return out


def page(t):
    s = {"season": SEASON, "leagueAbbrev": L.LEAGUE, "gamesPlayed": t["gp"], "teamName": {"default": NAME[t["c"]] + " U20"}}
    if t["G"]:
        s.update(wins=t["w"], losses=t["gp"] - t["w"], goalsAgainst=t["ga"], shotsAgainst=t["sa"], shutouts=t["so"], timeOnIce=f"{t['min']}:00")
    else:
        s.update(goals=t["g"], assists=t["a"], points=t["g"] + t["a"], pim=t["pim"], plusMinus=t["pm"])
    return {"position": "G" if t["G"] else "C", "seasonTotals": [s] if t["gp"] else []}


def main():
    days, out = play(), {}
    for name, runs in json.loads(sys.argv[1]).items():
        files = {}
        for r in runs:
            now = dt.datetime.fromisoformat(r).replace(tzinfo=dt.timezone.utc)
            day, full = L.reading_day(W, now)
            pages = days.get(day) or {}
            if day and not full:   # a run in the evening: only the countries whose game is over
                S = [x for x in L.schedule(W) if x[0] == day and x[1] + dt.timedelta(hours=2.6) <= now]
                was, done = days.get(max([d for d in days if d < day], default="")) or {}, {c for x in S for c in x[2:] if c}
                nat = {p: c for c, v in people().items() for p, _ in v}
                pages = {p: v if nat[p] in done else was.get(p) or {"position": v["position"]} for p, v in pages.items()}
            R = L.take(W, now, pages, SEASON, files.get(day))
            if R:
                files[day] = R
        out[name] = L.publish(W, sorted(files.items()), SEASON)
    json.dump(out, sys.stdout, ensure_ascii=False)


if __name__ == "__main__":
    main()
