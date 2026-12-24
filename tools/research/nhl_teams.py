"""NHL standings and team stats, nightly, for the NHL Teams page (data/nhlteams.js, DP.nhlteams).

Three NHL sources, all public JSON:
  * api-web.nhle.com/v1/standings/now: record, points, last 10, streak, home / road, division and wildcard places;
  * the stats API team summary report: power-play and penalty-kill %, shots and goals per game, faceoff %;
  * the stats API team realtime report: hits, blocks and takeaways (the teams' own, as they count in our categories).
The two stats reports name teams only by full name, so they are joined to the standings by that name.

    python tools/research/nhl_teams.py            fetch and publish
    python tools/research/nhl_teams.py --offline  publish from cached responses (tests)

It also files each team's share of the shot attempts at 5 on 5 as it stood every morning (raw/<season>/teamshots/share.json,
shares() below), for the test of goalie wins in goalie_share.py: how much a team shoots says a little about how often its
goalie wins, but this season can't tell yet, so no projection reads it.

Keeps the last good file when fewer than 32 teams come back from any source (a failed fetch never publishes a
partial table).
"""
import datetime as dt
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import nhl_api as API  # noqa: E402
import scoreboard as SB  # noqa: E402

CFG = json.load(open(os.path.join(ROOT, "config", "league.json"), encoding="utf-8"))
SEASON = CFG["season"][:4] + str(int(CFG["season"][:4]) + 1)   # "2026-27" -> "20262027"
OUT = os.path.join(ROOT, "data", "nhlteams.js")
SHARES = os.path.join(ROOT, *CFG["rawFolder"].split("/"), "teamshots", "share.json")
SOURCES = [
    {"name": "NHL standings (api-web.nhle.com)", "url": "https://api-web.nhle.com/v1/standings/now"},
    {"name": "NHL stats API team summary", "url": "https://api.nhle.com/stats/rest/en/team/summary"},
    {"name": "NHL stats API team realtime", "url": "https://api.nhle.com/stats/rest/en/team/realtime"},
]


def name_of(x):
    return (x or {}).get("default") if isinstance(x, dict) else x


def report(rep, today):
    try:
        d = API.team_season(SEASON, rep, f"nhlteams_{rep}_{today}", max_age_days=0.5)
    except API.IncompleteReport as e:
        print(f"  ! {e}")
        d = None
    return {r["teamFullName"]: r for r in (d or {}).get("data", [])}


def build(today):
    st = API.get(f"{API.WEB}/standings/now", f"nhlteams_standings_{today}", max_age_days=0.5) or {}
    rows = st.get("standings") or []
    summ, real = report("summary", today), report("realtime", today)
    if len(rows) < 32 or len(summ) < 32 or len(real) < 32:
        return None, f"only {len(rows)} standings / {len(summ)} summary / {len(real)} realtime rows"
    out, asof = {}, None
    for r in rows:
        ab, full = name_of(r.get("teamAbbrev")), name_of(r.get("teamName"))
        s, q = summ.get(full), real.get(full)
        if not ab or not s or not q:
            return None, f"no team reports for {full}"
        asof = r.get("date") or asof
        gp = r["gamesPlayed"]
        out[ab] = {
            "n": full, "conf": r.get("conferenceAbbrev"), "div": r.get("divisionName"), "divSeq": r.get("divisionSequence"),
            "confSeq": r.get("conferenceSequence"), "lgSeq": r.get("leagueSequence"), "wc": r.get("wildcardSequence"),
            "clinch": r.get("clinchIndicator") or "",
            "gp": gp, "w": r["wins"], "l": r["losses"], "otl": r["otLosses"], "pts": r["points"], "ppct": round(r["pointPctg"], 4),
            "rw": r.get("regulationWins"), "row": r.get("regulationPlusOtWins"), "gf": r["goalFor"], "ga": r["goalAgainst"],
            "l10": [r.get("l10Wins"), r.get("l10Losses"), r.get("l10OtLosses")], "l10gf": r.get("l10GoalsFor"), "l10ga": r.get("l10GoalsAgainst"),
            "stk": (r.get("streakCode") or "") + str(r.get("streakCount") or ""),
            "home": [r.get("homeWins"), r.get("homeLosses"), r.get("homeOtLosses")], "road": [r.get("roadWins"), r.get("roadLosses"), r.get("roadOtLosses")],
            "pp": round(s["powerPlayPct"] or 0, 4), "pk": round(s["penaltyKillPct"] or 0, 4), "fo": round(s["faceoffWinPct"] or 0, 4),
            "sfg": round(s["shotsForPerGame"] or 0, 2), "sag": round(s["shotsAgainstPerGame"] or 0, 2),
            # goals from the team summary: the standings' GF/GA count a shootout win as a goal (and a shootout loss as
            # one against), the summary's don't (data audit, 2026-12-13)
            "gfs": s.get("goalsFor"), "gas": s.get("goalsAgainst"),
            "sgp": s["gamesPlayed"], "rgp": q["gamesPlayed"], "hit": q["hits"], "blk": q["blockedShots"], "tk": q["takeaways"],
            "sat": round(q["satPct"] or 0, 4),
        }
    return {"asOf": asof, "season": SEASON, "src": SOURCES, "t": dict(sorted(out.items()))}, None


def game_shares(rows, last):
    """{team: [games, average share of the 5-on-5 shot attempts in them]} over the games up to the day `last`, from the
    per-game team rows (a row names its opponent, so a game's two rows name each other)"""
    by, out = {}, {}
    for r in rows:
        if r["gameDate"][:10] <= last:
            by.setdefault(r["gameId"], []).append(r)
    for two in by.values():
        if len(two) == 2 and all(r.get("satPct") is not None and r.get("opponentTeamAbbrev") for r in two):
            for me, them in (two, two[::-1]):
                t = out.setdefault(them["opponentTeamAbbrev"], [0, 0.0])
                t[0] += 1
                t[1] += me["satPct"]
    return {t: [n, round(s / n, 4)] for t, (n, s) in out.items()}


def shares(rows, last, path=SHARES):
    """Adds every game day up to `last` that isn't on file: {"teams": [...], "days": {day: {"gp": [...], "sat": [...]}}}, in the
    teams' order. A day on file stays as it was filed. Returns the days added."""
    doc = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {
        "what": "Each NHL team's average share of the shot attempts at 5 on 5 (SAT%) in its games through that day", "src": "NHL stats API, team realtime report", "teams": [], "days": {}}
    new = [d for d in sorted({r["gameDate"][:10] for r in rows}) if d <= last and d not in doc["days"]]
    for d in new:
        now = game_shares(rows, d)
        doc["teams"] += sorted(set(now) - set(doc["teams"]))
        doc["days"][d] = {"gp": [now.get(t, [0, None])[0] for t in doc["teams"]], "sat": [now.get(t, [0, None])[1] for t in doc["teams"]]}
    if new:
        doc["days"] = dict(sorted(doc["days"].items()))
        os.makedirs(os.path.dirname(path), exist_ok=True)
        body = ",\n".join(json.dumps(d) + ":" + json.dumps(v, separators=(",", ":")) for d, v in doc["days"].items())   # (a line a day)
        with open(path, "w", encoding="utf-8") as fh:
            fh.write("{" + "".join(json.dumps(k) + ":" + json.dumps(doc[k], separators=(",", ":")) + ",\n" for k in ("what", "src", "teams")) + '"days":{\n' + body + "\n}}\n")
    return new


def file_shares():
    try:
        last = (SB.game_day(SB.now_utc()) - dt.timedelta(days=1)).isoformat()   # tonight's games aren't over
        new = shares(API.team_games(int(SEASON), "realtime"), last)
        print(f"Shot shares: {len(new)} days filed" + (f" (to {new[-1]})" if new else ""))
    except Exception as e:   # the standings go on without it; the next night files the day
        print(f"  ! shot shares not filed: {e}")


def main():
    if "--offline" in sys.argv:
        API.OFFLINE = True
    file_shares()
    today = dt.datetime.now(dt.timezone.utc).date().isoformat()
    doc, why = build(today)
    if not doc:
        print(f"NHL teams: not published ({why}); keeping the last file")
        return
    txt = ("/* generated by tools/research/nhl_teams.py - do not edit */\nwindow.DP=window.DP||{};DP.nhlteams="
           + json.dumps(doc, separators=(",", ":"), sort_keys=True) + ";\n")
    if not os.path.exists(OUT) or open(OUT, encoding="utf-8").read() != txt:
        open(OUT, "w", encoding="utf-8").write(txt)
    print(f"NHL teams: {len(doc['t'])} teams, standings as of {doc['asOf']} -> data/nhlteams.js")


if __name__ == "__main__":
    main()
