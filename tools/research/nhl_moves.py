"""NHL roster moves: night-to-night differences in the 32 NHL teams' current rosters (NHL web API).

The NHL's roster endpoint (api-web.nhle.com/v1/roster/{team}/current) lists each team's current NHL roster, injured
players included. Comparing tonight's lists with last night's gives the moves: a player who appears on a roster was
called up, claimed, traded for or signed; one who leaves every roster was sent down, waived and not claimed yet,
released or retired; one who moves from one roster to another was traded or claimed. The endpoint does not say which,
so the page words it that way.

    python tools/research/nhl_moves.py            tonight: compare with raw/<season>/rosters/last.json
    python tools/research/nhl_moves.py --offline  use only cached responses (tests)
    python tools/research/nhl_moves.py --publish  rewrite data/nhlmoves.js from log.json and last.json (no fetch)

Writes raw/<season>/rosters/last.json (tonight's rosters), raw/<season>/rosters/log.json (moves, 180 days) and
data/nhlmoves.js (DP.nhlmoves: the last 45 days, with Fantrax ids for players in data/league.js).
A night where fewer than 30 rosters load is skipped (no moves logged, last.json kept), so a failed fetch never looks
like a mass send-down.

A move's date is the (UTC) day of the refresh that first saw it, not when the team made it: the roster lists carry no
times. Most refreshes run after midnight Eastern (1:17 and 5:17 AM ET), so an afternoon or evening move usually shows
under the next day; the pages say "seen <date>". Checked against the game logs (2026-12-18): no player had played for
his new team before the date of his call-up.
"""
import datetime as dt
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import nhl_api as API  # noqa: E402

CFG = json.load(open(os.path.join(ROOT, "config", "league.json"), encoding="utf-8"))
RAW = os.path.join(ROOT, *CFG.get("rawFolder", "raw/2026-27").split("/"), "rosters")
LAST, LOG = os.path.join(RAW, "last.json"), os.path.join(RAW, "log.json")
OUT = os.path.join(ROOT, "data", "nhlmoves.js")
KEEP_DAYS, PUBLISH_DAYS, MIN_TEAMS = 180, 45, 30


def fetch_rosters(today):
    teams, info = {}, {}
    for t in API.NHL_TEAMS:
        d = API.get(f"{API.WEB}/roster/{t}/current", f"rosternow_{t}_{today}", max_age_days=0.5)
        if not d:
            continue
        ids = []
        for grp in ("forwards", "defensemen", "goalies"):
            for p in d.get(grp) or []:
                pid = p.get("id")
                if not pid:
                    continue
                ids.append(pid)
                nm = f"{(p.get('firstName') or {}).get('default', '')} {(p.get('lastName') or {}).get('default', '')}".strip()
                info[str(pid)] = [nm, p.get("positionCode") or ""]
        if ids:
            teams[t] = sorted(ids)
    return teams, info


def diff(prev, cur, info, prev_info, date):
    """Moves between two snapshots: [date, nhl id, name, position, from team or '', to team or '']."""
    where_prev = {pid: t for t, ids in prev.items() for pid in ids}
    where_cur = {pid: t for t, ids in cur.items() for pid in ids}
    teams_both = set(prev) & set(cur)   # only teams loaded both nights can tell us anything
    out = []
    for pid in sorted(set(where_prev) | set(where_cur)):
        a, b = where_prev.get(pid, ""), where_cur.get(pid, "")
        if a == b:
            continue
        if (a and a not in teams_both) or (b and b not in teams_both):
            continue
        nm, pos = info.get(str(pid)) or prev_info.get(str(pid)) or ["", ""]
        out.append([date, pid, nm, pos, a, b])
    return out


def fantrax_ids():
    """{nhl id: fantrax id} from data/league.js, if it exists."""
    path = os.path.join(ROOT, "data", "league.js")
    if not os.path.exists(path):
        return {}
    txt = open(path, encoding="utf-8").read()
    i = txt.find("DP.players=")
    if i < 0:
        return {}
    j = txt.find(";\n", i)
    try:
        players = json.loads(txt[i + len("DP.players="):j])
    except ValueError:
        return {}
    return {p["nhl"]: p["id"] for p in players if p.get("nhl")}


def main():
    if "--offline" in sys.argv:
        API.OFFLINE = True
    today = dt.date.fromisoformat(os.environ.get("DP_TODAY", dt.date.today().isoformat()))
    if "--publish" in sys.argv:
        last, log = json.load(open(LAST, encoding="utf-8")), json.load(open(LOG, encoding="utf-8"))
        body = publish(log, last["teams"], dt.date.fromisoformat(log.get("updated") or last["date"]))
        print(f"data/nhlmoves.js rewritten: {len(body['ev'])} moves")
        return
    os.makedirs(RAW, exist_ok=True)
    cur, info = fetch_rosters(today.isoformat())
    if len(cur) < MIN_TEAMS:
        print(f"NHL rosters: only {len(cur)} of {len(API.NHL_TEAMS)} loaded; keeping last night's snapshot, no moves logged")
        return
    last = json.load(open(LAST, encoding="utf-8")) if os.path.exists(LAST) else None
    log = json.load(open(LOG, encoding="utf-8")) if os.path.exists(LOG) else {"since": today.isoformat(), "moves": []}
    new = []
    if last and last.get("date") != today.isoformat():
        new = diff({t: ids for t, ids in last["teams"].items()}, cur, info, last.get("info") or {}, today.isoformat())
        log["moves"] = [m for m in log["moves"] if m[0] != today.isoformat()] + new
    elif last and last.get("date") == today.isoformat() and last.get("prev"):
        # a second run on the same day compares with the night before again (so re-runs don't lose or double moves)
        new = diff(last["prev"]["teams"], cur, info, last["prev"].get("info") or {}, today.isoformat())
        log["moves"] = [m for m in log["moves"] if m[0] != today.isoformat()] + new
    elif last and last.get("date") == today.isoformat():
        # the first day (no night before): compare with today's first snapshot, which stays the base for the rest of
        # the day. Each re-run used to replace it, so the first day's six moves (2026-12-12) were never logged
        new = diff(last["teams"], cur, info, last.get("info") or {}, today.isoformat())
        log["moves"] = [m for m in log["moves"] if m[0] != today.isoformat()] + new
    cutoff = (today - dt.timedelta(days=KEEP_DAYS)).isoformat()
    log["moves"] = [m for m in log["moves"] if m[0] >= cutoff]
    log["updated"] = today.isoformat()
    prev = last if last and last.get("date") != today.isoformat() else ((last or {}).get("prev") or last)
    snap = {"date": today.isoformat(), "teams": cur, "info": info}
    if prev:
        snap["prev"] = {"date": prev.get("date"), "teams": prev["teams"], "info": prev.get("info") or {}}
    json.dump(snap, open(LAST, "w", encoding="utf-8"), separators=(",", ":"), sort_keys=True)
    json.dump(log, open(LOG, "w", encoding="utf-8"), indent=0, separators=(",", ":"))
    body = publish(log, cur, today)
    print(f"NHL rosters: {len(cur)} teams, {body['players']} players; {len(new)} moves tonight"
          f"{' (first snapshot: moves start tomorrow)' if not last else ''}; {len(body['ev'])} in data/nhlmoves.js")


def publish(log, cur, today):
    """data/nhlmoves.js: the last PUBLISH_DAYS days of the log, with Fantrax ids."""
    fx = fantrax_ids()
    pub_cut = (today - dt.timedelta(days=PUBLISH_DAYS)).isoformat()
    ev = [m + [fx.get(m[1], "")] for m in log["moves"] if m[0] >= pub_cut]
    body = {"since": log.get("since"), "updated": today.isoformat(), "teams": len(cur), "players": sum(len(v) for v in cur.values()), "ev": ev,
            "note": "Night-to-night changes in the NHL's current team rosters (NHL web API). A player added to a roster was "
                    "called up, claimed, traded for or signed; one off every roster was sent down, waived, released or retired."}
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("/* generated by tools/research/nhl_moves.py - do not edit */\nwindow.DP=window.DP||{};\nDP.nhlmoves=")
        json.dump(body, f, separators=(",", ":"))
        f.write(";\n")
    return body


if __name__ == "__main__":
    main()
