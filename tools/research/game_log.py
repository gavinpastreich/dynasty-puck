"""Game logs: every player's NHL regular-season games this season, one row per game, for the game log on player pages.

The NHL stats API's per-game rows (isAggregate=false) for one game day at a time, from the same four skater reports
and one goalie report the live scoreboard reads, give every game's line with the league's categories in it (goals,
assists, PIM, shots, special-teams points, hits, blocks, takeaways, and the shot attempts / PP / PK ice time that Cor
is estimated from with the published Cor model), plus the team, opponent and home/road of the game. The NHL web API's
own game log has no hits, blocks or takeaways, and browsers can't read either API directly (no CORS header).

    python tools/research/game_log.py              fetch the days not stored yet (and re-read the last few)
    python tools/research/game_log.py --offline    publish from the stored days only (tests, no network)

Stores raw/<season>/gamelog/<date>.json, one file per game day: {"s": {nhl id: skater row}, "g": {nhl id: goalie row}}
(rows in COLS_S / COLS_G order). A stored day is final once it is REFETCH days old: the last REFETCH days are read
again each night, so a stat correction (a hit moved from one player to another) still lands. A day the schedule
says had games but whose reports come back empty is not stored (a failed fetch never looks like a night off).
Publishes data/gl/<NHL team>.js (DP.gl[team]), each player under the NHL team he is with now, so a player page loads
one small file: {"day0": first day of the season, "p": {fantrax id: [[day, team, ...stats], ...]}}.
"""
import datetime as dt
import json
import os
import re
import sys
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import nhl_api as API  # noqa: E402
import scoreboard as SB  # noqa: E402

CFG = json.load(open(os.path.join(ROOT, "config", "league.json"), encoding="utf-8"))
RAW = os.path.join(ROOT, *CFG.get("rawFolder", "raw/2026-27").split("/"), "gamelog")
OUT_DIR = os.path.join(ROOT, "data", "gl")
REFETCH = 3
COLS_S = ["team", "opp", "home", "g", "a", "pim", "sog", "stp", "hit", "blk", "tk", "sat", "pp", "shtoi", "toi"]
COLS_G = ["team", "opp", "home", "gs", "w", "ga", "sa", "sho", "toi"]


def published():
    """Players (DP.players), the season's weeks and the Cor model from data/league.js, plus the NHL schedule."""
    src = open(os.path.join(ROOT, "data", "league.js"), encoding="utf-8").read()
    meta = json.loads(re.search(r"DP\.meta=(\{.*?\});\n", src, re.S).group(1))
    players = json.loads(re.search(r"DP\.players=(\[.*?\]);\n", src, re.S).group(1))
    m = re.search(r"DP\.nhl=(\{.*?\});\n", src, re.S)
    nhl = json.loads(m.group(1)) if m else {}
    return meta, players, nhl


def day_report(kind, rep, day):
    """One NHL stats report for one game day, one row per player per game (isAggregate=false keeps the team,
    opponent and home/road of each game, which the aggregated rows drop)."""
    exp = urllib.parse.quote(f'gameDate>="{day}" and gameDate<="{day}" and gameTypeId=2')
    url = f"{API.STATS}/{kind}/{rep}?isAggregate=false&isGame=true&cayenneExp={exp}"
    d = API.get_paged(url, f"gl_{kind}_{rep}_{day}", max_age_days=0.25, uniq=("playerId", "gameId"))
    return {r["playerId"]: r for r in (d or {}).get("data", [])}


def day_rows(day):
    reps = {rep: day_report("skater", rep, day) for rep in SB.SK_REPORTS}
    rs = {}
    for pid, r in reps["summary"].items():
        if not r.get("gamesPlayed"):
            continue
        re_, sh, ti = reps["realtime"].get(pid, {}), reps["summaryshooting"].get(pid, {}), reps["timeonice"].get(pid, {})
        rs[str(pid)] = [r.get("teamAbbrev") or "", r.get("opponentTeamAbbrev") or "", 1 if r.get("homeRoad") == "H" else 0,
                        r["goals"], r["assists"], r["penaltyMinutes"], r["shots"], (r.get("ppPoints") or 0) + (r.get("shPoints") or 0),
                        re_.get("hits") or 0, re_.get("blockedShots") or 0, re_.get("takeaways") or 0, sh.get("satTotal") or 0,
                        round((ti.get("ppTimeOnIce") or 0) / 60.0, 2), round((ti.get("shTimeOnIce") or 0) / 60.0, 2),
                        round((ti.get("timeOnIce") or 0) / 60.0, 2)]
    rg = {}
    for pid, r in day_report("goalie", "summary", day).items():
        if not r.get("gamesPlayed"):
            continue
        rg[str(pid)] = [r.get("teamAbbrev") or "", r.get("opponentTeamAbbrev") or "", 1 if r.get("homeRoad") == "H" else 0,
                        r.get("gamesStarted") or 0, r["wins"], r["goalsAgainst"], r["shotsAgainst"], r["shutouts"],
                        round((r.get("timeOnIce") or 0) / 60.0, 2)]
    return rs, rg


def scheduled_days(nhl, day0):
    """Dates with NHL games from the schedule in data/league.js (rows [day index, opponent, home])."""
    days = set()
    for rows in (nhl.get("sched") or {}).values():
        for r in rows:
            days.add(r[0])
    return {(day0 + dt.timedelta(days=d)).isoformat() for d in days}


def fetch(meta, nhl, today):
    day0 = dt.date.fromisoformat(meta["weeks"][0]["start"])
    games_on = scheduled_days(nhl, day0)
    last = today - dt.timedelta(days=1)   # yesterday's games are over by the nightly run
    os.makedirs(RAW, exist_ok=True)
    got, skipped = 0, []
    d = day0
    while d <= last:
        key = d.isoformat()
        path = os.path.join(RAW, key + ".json")
        fresh = (today - d).days <= REFETCH
        if (not os.path.exists(path) or fresh) and key in games_on and not API.OFFLINE:
            rs, rg = day_rows(key)
            if rs or rg:
                body = {"s": rs, "g": rg}
                old = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else None
                if body != old:
                    json.dump(body, open(path, "w", encoding="utf-8"), separators=(",", ":"), sort_keys=True)
                got += 1
            else:
                skipped.append(key)
        d += dt.timedelta(days=1)
    return got, skipped


def publish(meta, players, nhl):
    day0 = dt.date.fromisoformat(meta["weeks"][0]["start"])
    cor = meta.get("corModel") or [1, 0, 0, 0]
    by_nhl = {p["nhl"]: p for p in players if p.get("nhl")}
    logs = {}
    for fn in sorted(os.listdir(RAW)) if os.path.isdir(RAW) else []:
        if not fn.endswith(".json"):
            continue
        key = fn[:-5]
        di = (dt.date.fromisoformat(key) - day0).days
        rec = json.load(open(os.path.join(RAW, fn), encoding="utf-8"))
        for pid, r in rec.get("s", {}).items():
            p = by_nhl.get(int(pid))
            if not p or p.get("pos") == "G":
                continue
            h = dict(zip(COLS_S, r))
            c = cor[0] * h["sat"] + cor[1] * h["pp"] + cor[2] * h["shtoi"] + cor[3] * 1
            logs.setdefault(p["id"], []).append([di, h["team"], h["opp"], h["home"], h["g"], h["a"], h["pim"], h["sog"], h["stp"], h["hit"], h["blk"], h["tk"], round(c, 1), round(h["toi"], 1)])
        for pid, r in rec.get("g", {}).items():
            p = by_nhl.get(int(pid))
            if not p or p.get("pos") != "G":
                continue
            h = dict(zip(COLS_G, r))
            logs.setdefault(p["id"], []).append([di, h["team"], h["opp"], h["home"], h["gs"], h["w"], h["ga"], h["sa"], h["sho"], round(h["toi"], 1)])
    files, by_id = {}, {p["id"]: p for p in players}
    for fid, rows in logs.items():
        p = by_id[fid]
        team = p.get("nt") or (p.get("t") if p.get("t") and p["t"].isalpha() else "") or "FA"   # the page looks in the same place
        files.setdefault(team, {})[fid] = rows
    os.makedirs(OUT_DIR, exist_ok=True)
    keep = set()
    for team, body in files.items():
        name = re.sub(r"[^A-Z]", "", team.upper()) or "FA"
        keep.add(name + ".js")
        doc = {"day0": day0.isoformat(), "sk": ["day", "team", "opp", "home", "G", "A", "PIM", "SOG", "STP", "Hit", "Blk", "Tk", "Cor", "TOI"],
               "gk": ["day", "team", "opp", "home", "GS", "W", "GA", "SA", "SHO", "TOI"], "p": body}
        txt = ("/* generated by tools/research/game_log.py - do not edit */\nwindow.DP=window.DP||{};DP.gl=DP.gl||{};DP.gl[" + json.dumps(name) + "]="
               + json.dumps(doc, separators=(",", ":"), sort_keys=True) + ";\n")
        path = os.path.join(OUT_DIR, name + ".js")
        if not os.path.exists(path) or open(path, encoding="utf-8").read() != txt:
            open(path, "w", encoding="utf-8").write(txt)
    for fn in os.listdir(OUT_DIR):
        if fn.endswith(".js") and fn not in keep:
            os.remove(os.path.join(OUT_DIR, fn))
    return len(logs), sum(len(v) for v in logs.values()), len(files)


def main():
    if "--offline" in sys.argv:
        API.OFFLINE = True
    meta, players, nhl = published()
    today = SB.game_day(SB.now_utc()) if "DP_TODAY" not in os.environ else dt.date.fromisoformat(os.environ["DP_TODAY"])
    got, skipped = fetch(meta, nhl, today)
    n, rows, nf = publish(meta, players, nhl)
    print(f"Game logs: {got} days read{' (no rows for ' + ', '.join(skipped) + ': kept out)' if skipped else ''}; "
          f"{rows} games for {n} players in {nf} team files -> data/gl/")


if __name__ == "__main__":
    main()
