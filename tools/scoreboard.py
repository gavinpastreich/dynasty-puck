#!/usr/bin/env python3
"""Weekly category results from Fantrax lineups x NHL stats.

  scoreboard()  the fantasy week being played: category totals so far for each team's locked (Active) lineup.
                Finished days come from the NHL stats API (exact); the game day in progress comes from the NHL
                live feeds (box score + play-by-play + shift charts), so the numbers move while games are on.
  history()     every finished week, saved to raw/<season>/weekly/week_NN.json so builds reproduce offline.

Lineups lock weekly, and Fantrax's public API returns the locked lineup of any period, so both are a straight
lookup: who was Active that week x what those players did in NHL games that week. Cor is counted from NHL
play-by-play (tools/pbp_cor.py: on-ice shot attempts at 5-on-5 and with a goalie pulled), with the season model as
the fallback; Fantrax's own count differs by a little, so a near-tie in Cor can still come out the other way. With
it the rebuilt score of weeks 1-10 matches Fantrax's official one in 68 of 70 matchups (61 with the model alone).

Used by build_data.py (nightly). Run directly for the small live file, without a full data build:
    python tools/scoreboard.py --out score.json                 one pass
    python tools/scoreboard.py --session --out score.json --publish "bash tools/live_publish.sh score.json"
                                                    the GitHub Action "Live scoreboard": stays up for the game night
    While the World Juniors are on the session also publishes their scores of the day (wjc.json, wjc_refresh() below).
    DP_NOW=2026-11-05T02:30:00Z python tools/scoreboard.py --out /tmp/x.json    (pretend it is another time)
"""
import datetime as dt
import json
import os
import re
import sys
import time
from collections import defaultdict

import nhl_api as API
import pbp_cor as PC

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SK_REPORTS = ("summary", "realtime", "summaryshooting", "timeonice")
# SVx = the NHL's saves minus (shots - goals against). A goal isn't always a shot on goal, so saves / shots (the NHL's and
# Fantrax's save %) can sit above 1 - GA/SA; SV% = 1 - (GA - SVx) / SA. Weeks saved before it existed count it as 0.
TOT_KEYS = ("PtD", "G", "A", "GA2", "PIM", "SOG", "STP", "Hit", "Blk", "Tk", "Cor", "W", "GA", "SA", "SHO", "GGP", "GTOI", "SGP", "SVx")
STARTED = ("LIVE", "CRIT", "FINAL", "OFF")   # NHL gameState values for a game that has begun
DONE = ("FINAL", "OFF")
DAY_ROLLOVER_H = 4   # the "game day" runs until 4 AM Eastern, so late West-coast games stay on their own day
ET = dt.timezone(dt.timedelta(hours=-5))   # only used to pick calendar days; the hour of DST drift doesn't matter


def now_utc():
    s = os.environ.get("DP_NOW")
    return dt.datetime.fromisoformat(s.replace("Z", "+00:00")) if s else dt.datetime.now(dt.timezone.utc)


def game_day(now):
    """The NHL calendar day whose games are 'tonight' (Eastern, rolling over at 4 AM)."""
    return (now.astimezone(ET) - dt.timedelta(hours=DAY_ROLLOVER_H)).date()


# ----------------------------------------------------------------------------- NHL stats rows
def skater_rows(summ, real, shot, toi):
    out = {}
    for pid, r in summ.items():
        re_, sh, ti = real.get(pid, {}), shot.get(pid, {}), toi.get(pid, {})
        out[pid] = {
            "gp": r["gamesPlayed"], "g": r["goals"], "a": r["assists"], "pts": r["points"],
            "pim": r["penaltyMinutes"], "sog": r["shots"],
            "stp": (r.get("ppPoints") or 0) + (r.get("shPoints") or 0),
            "hit": re_.get("hits") or 0, "blk": re_.get("blockedShots") or 0, "tk": re_.get("takeaways") or 0,
            "gv": re_.get("giveaways") or 0,
            "att": re_.get("totalShotAttempts") or 0,   # every try, on net or not (none on file before 2022-23)
            "sat": sh.get("satTotal") or 0, "satf": sh.get("satFor") or 0, "sata": sh.get("satAgainst") or 0,
            "pp": (ti.get("ppTimeOnIce") or 0) / 60.0, "shtoi": (ti.get("shTimeOnIce") or 0) / 60.0,
            "toi": (ti.get("timeOnIce") or 0) / 60.0, "team": r.get("teamAbbrevs"), "pos": r.get("positionCode"),
        }
    return out


def goalie_rows(gsum):
    return {r["playerId"]: {"gp": r["gamesPlayed"], "gs": r.get("gamesStarted"), "w": r["wins"],
                            "ga": r["goalsAgainst"], "sa": r["shotsAgainst"], "sho": r["shutouts"],
                            "gaa": r["goalsAgainstAverage"], "sv": r["savePct"], "svs": r.get("saves"), "toi": (r.get("timeOnIce") or 0) / 60.0,
                            "team": r.get("teamAbbrevs")} for r in gsum}


def cor_fn(cor_model):
    """A skater row's Cor: counted from play-by-play when the row carries it ("corx", from count_cor), else the
    season model from the stats API's shot attempts and PP / PK minutes."""
    return lambda h: h["corx"] if "corx" in h else cor_model[0] * h["sat"] + cor_model[1] * h["pp"] + cor_model[2] * h["shtoi"] + cor_model[3] * h["gp"]


def count_cor(sk, start, end, today=None):
    """Counted Cor on the skater rows of the stats-API range start..end, but only when every game day in the range is
    counted (else every row keeps the model, so a week and its days always use the same Cor). Returns "pbp" or
    "model" (what was used), for the saved files."""
    if API.OFFLINE or not sk or not PC.days_counted(start, end, today):
        return "model"
    PC.apply(sk, start, end, today)
    return "pbp"


def range_stats(start, end, max_age_days=0.02):
    """Per-player totals over start..end (inclusive) from the NHL stats API."""
    reps = {rep: {r["playerId"]: r for r in API.range_report("skater", rep, start, end, max_age_days=max_age_days)} for rep in SK_REPORTS}
    for rep in SK_REPORTS:   # an empty report while others have the games: the NHL's hiccup, not worth keeping for half an hour
        if any(reps.values()) and not reps[rep]:
            reps[rep] = {r["playerId"]: r for r in API.range_report("skater", rep, start, end, max_age_days=0)}
    return (skater_rows(reps["summary"], reps["realtime"], reps["summaryshooting"], reps["timeonice"]),
            goalie_rows(API.range_report("goalie", "summary", start, end, max_age_days=max_age_days)))


# ----------------------------------------------------------------------------- Fantrax lineups
def period_lineups(period, teams, snap=None):
    """{team code: [(fantrax id, slot position F/D/G)]} for the Active slots of a Fantrax period (the locked lineup)."""
    import fantrax_api as FX
    if FX.LEAGUE_SERVER or (snap or {}).get("source") == "league-server":   # the league lives on the app's server
        return FX.server_lineups(period, snap)
    code = lambda tid: (teams.get(tid) or {}).get("code") or tid
    if not API.OFFLINE:
        try:
            d = FX._fetch(f"getTeamRosters?leagueId={FX.LEAGUE_ID}&period={period}")
            out = {code(tid): [(it["id"], it.get("position")) for it in t.get("rosterItems", []) if it.get("status") == "ACTIVE"]
                   for tid, t in (d.get("rosters") or {}).items()}
            # every team or none: the live job keeps what it gets for the whole week, so half an answer would leave the
            # other teams without a score all night
            gone = [c for c in ((t or {}).get("code") or tid for tid, t in (teams or {}).items()) if not out.get(c)]
            other = FX.other_period(d, period)
            if out and any(out.values()) and not gone and not other:
                return out
            if other:
                print(f"  ! Fantrax answered with period {other}'s lineups when asked for period {period}: not used")
            elif gone:
                print(f"  ! Fantrax lineups for period {period} came without {len(gone)} of {len(teams)} teams: not used")
        except Exception as e:
            print(f"  ! Fantrax lineups for period {period} failed: {e}")
    cur = (snap or {}).get("current") or {}
    if cur.get("period") == period and cur.get("active"):   # the nightly snapshot kept the ids (no slot positions)
        return {c: [(fid, None) for fid in ids] for c, ids in cur["active"].items()}
    return None


# ----------------------------------------------------------------------------- fx.json: fresh Fantrax rosters for the site
# The site can't read Fantrax itself any more: the API needs a key (since Dec 16, 2026), and a key in a public page
# would be anyone's. So this job, which holds the key, publishes what the site's live sync used to fetch: the rosters
# for the next lineup lock and the standings, trimmed to the fields assets/js/live.js reads, next to score.json.
FX_EVERY = 15 * 60   # seconds between Fantrax reads for fx.json
FX_STAND = {}        # {fx.json path: (standings, when they were read)}: the last ones this run had


def fx_period(snap, now):
    """The Fantrax period whose lineups can still change (the next lock), from the nightly snapshot's periods."""
    import fantrax_api as FX
    ps = (snap or {}).get("periods") or []
    for p in ps:
        try:
            if FX._ts(p["start"]) > now:
                return p["n"]
        except (KeyError, ValueError, TypeError):
            continue
    return ps[-1]["n"] if ps else None


def fx_overlay(period, fetch, known=None):
    """{period, rosters, standings, picks} for fx.json, or None when Fantrax doesn't send a whole league (`known` = the
    snapshot's teams: one of them missing from the answer would lose all its players on the site) or sends another period."""
    import fantrax_api as FX
    ros = fetch(f"getTeamRosters?leagueId={FX.LEAGUE_ID}" + (f"&period={period}" if period else ""))
    teams, n = {}, 0
    for tid, t in ((ros or {}).get("rosters") or {}).items():
        items = [{"id": it["id"], "position": it.get("position"), "status": it.get("status"), "salary": it.get("salary"),
                  "contract": {"name": (it.get("contract") or {}).get("name")}} for it in t.get("rosterItems") or [] if it.get("id")]
        n += len(items)
        teams[tid] = {"teamName": t.get("teamName"), "salaryCap": t.get("salaryCap"), "rosterItems": items}
    if n < FX.MIN_ROSTERED or FX.missing_teams(teams, known) or FX.other_period(ros, period):
        return None
    try:
        st = fetch(f"getStandings?leagueId={FX.LEAGUE_ID}")
        st = [{k: r.get(k) for k in ("teamId", "teamName", "rank", "points", "gamesBack", "winPercentage")} for r in st] \
            if isinstance(st, list) and st else None
    except Exception:
        st = None
    return dict({"period": (ros or {}).get("period") or period, "rosters": teams, "standings": st}, **fx_picks(fetch, teams))


def fx_picks(fetch, teams):
    """{"picks": {"rounds": ["2027-1", ...], "moved": [[2027, 1, original owner, owner], ...]}} (Fantrax team ids): the
    rounds that came whole, and the picks in them another team owns. Every other pick of those rounds is with its first
    owner. {} when the call fails: the site then keeps the nightly build's picks."""
    import fantrax_api as FX
    try:
        d = fetch(f"getDraftPicks?leagueId={FX.LEAGUE_ID}")
        got = {}
        for p in d["futureDraftPicks"]:
            got.setdefault((int(p["year"]), int(p["round"])), {})[p["originalOwnerTeamId"]] = p["currentOwnerTeamId"]
        whole = {k: v for k, v in got.items() if set(v) == set(teams) and set(v.values()) <= set(teams)}
        if not whole:
            return {}
        return {"picks": {"rounds": [f"{y}-{r}" for y, r in sorted(whole)],
                          "moved": [[y, r, o, w] for (y, r), v in sorted(whole.items()) for o, w in sorted(v.items()) if o != w]}}
    except Exception:
        return {}


def fx_refresh(path, snap, now, fetch=None, log=print):
    """Rewrites fx.json from Fantrax (only with an API key); True when its contents changed. A read that fails or
    sends less than a whole league leaves the file as it was."""
    import fantrax_api as FX
    if not FX.API_KEY or API.OFFLINE or FX.LEAGUE_SERVER or (snap or {}).get("source") == "league-server":
        return False   # (a league living on the app's league server has nothing to sync from Fantrax)
    try:
        fx = fx_overlay(fx_period(snap, now), fetch or FX._fetch, (snap or {}).get("teams"))
    except Exception as e:
        log(f"  ! Fantrax rosters for the site failed: {e}")
        return False
    if fx is None:
        log("  ! Fantrax sent less than a whole league, or another period: fx.json left as it was")
        return False
    prev = None
    try:
        with open(path, encoding="utf-8") as f:
            prev = json.load(f)
    except (OSError, ValueError):
        pass
    # only the standings call failed: the last ones read go on, with the time they were read (standingsAt), so the site
    # can tell them from newer ones in its nightly build. FX_STAND holds them when a failed publish removed the file
    if not fx["standings"]:
        last = (prev["standings"], prev.get("standingsAt") or prev.get("at")) if (prev or {}).get("standings") else FX_STAND.get(path)
        if last:
            fx = dict(fx, standings=last[0], standingsAt=last[1])
    if "picks" not in fx and (prev or {}).get("picks"):   # the same for the picks
        fx = dict(fx, picks=prev["picks"], picksAt=prev.get("picksAt") or prev.get("at"))
    fx = dict(fx, at=now.astimezone(dt.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"))
    if fx["standings"]:
        FX_STAND[path] = (fx["standings"], fx.get("standingsAt") or fx["at"])
    when = ("at", "standingsAt", "picksAt")
    if prev and {k: v for k, v in prev.items() if k not in when} == {k: v for k, v in fx.items() if k not in when}:
        return False
    with open(path, "w", encoding="utf-8") as f:
        json.dump(fx, f, separators=(",", ":"))
    return True


# ----------------------------------------------------------------------------- wjc.json: the World Juniors' scores of the day
WJC = os.path.join(HERE, "research", "wjc.json")
WJC_EVERY, WJC_WAIT = 15 * 60, 8   # seconds between two readings of NHL.com's story, and how long one may take


def wjc_on(now):
    """Is a World Juniors tournament being played? False when its file can't be read."""
    try:
        with open(WJC, encoding="utf-8") as f:
            W = json.load(f)
        return W["start"] <= str(game_day(now)) <= W["end"]
    except Exception:
        return False


def wjc_refresh(path, now, log=print, cmd=None):
    """Has tools/research/wjc_results.py --live write the day's World Juniors scores for the site to `path`; True when they
    changed. It runs as a program of its own with a time limit, so whatever goes wrong in it (NHL.com down or hanging, a
    story in another form, a fault in the reader) is one line in this log and the scoreboard goes on."""
    import subprocess

    def there():
        if not os.path.exists(path):
            return None
        with open(path, "rb") as f:
            return f.read()
    try:
        if API.OFFLINE or not wjc_on(now):
            return False
        was = there()
        r = subprocess.run(cmd or [sys.executable, os.path.join(HERE, "research", "wjc_results.py"), "--live=" + path, "--now=" + now.isoformat()],
                           stdin=subprocess.DEVNULL, capture_output=True, text=True, errors="replace", timeout=WJC_WAIT)
        if r.returncode:
            raise RuntimeError(((r.stderr or r.stdout).strip().splitlines() or ["no reason given"])[-1])
        return there() != was
    except Exception as e:
        log(f"  ! World Juniors scores not read: {'no answer in time' if isinstance(e, subprocess.TimeoutExpired) else str(e)[:200]}")
        return False


def last_lineups(snap):
    """(period, {team code: [(fantrax id, None)]}): the last locked lineups the nightly Fantrax snapshot kept. For a week
    whose own lineups can't be read (Fantrax has refused requests without an API key since Dec 16, 2026) the live
    scoreboard uses them as an estimate, labeled as one (score.json "est"); the saved weekly history never does."""
    cur = (snap or {}).get("current") or {}
    if cur.get("period") and cur.get("active"):
        return cur["period"], {c: [(fid, None) for fid in ids] for c, ids in cur["active"].items()}
    return None, None


def kept_lineups(sc, teams):
    """{"n": week, "v": lineups} from the last published score.json when it scored its week with that week's own locked
    lineups for every team (not an estimate), else None. Lineups are locked for the week, so a run that can't read
    Fantrax goes on with them instead of going back to an older week's lineups."""
    T = (sc or {}).get("teams") or {}
    codes = {(t or {}).get("code") or tid for tid, t in (teams or {}).items()}
    if (sc or {}).get("est") or not (sc or {}).get("week") or not T or codes - set(T) or not all(t.get("active") for t in T.values()):
        return None
    return {"n": sc["week"], "v": {c: [(a.strip("*"), None) for a in t["active"]] for c, t in T.items()}}


def period_bench(period, teams):
    """{team code: {'bench': [(fantrax id, position)], 'minors': [...]}} for a Fantrax period: the players who were not in
    the locked lineup (Reserve = bench, Minors), for the "lineup regrets" (what a swap would have changed). The app's
    league server keeps only the starters at each lock, so a league living there has none."""
    import fantrax_api as FX
    code = lambda tid: (teams.get(tid) or {}).get("code") or tid
    if API.OFFLINE or FX.LEAGUE_SERVER:
        return None
    try:
        d = FX._fetch(f"getTeamRosters?leagueId={FX.LEAGUE_ID}&period={period}")
        out = {}
        for tid, t in (d.get("rosters") or {}).items():
            items = t.get("rosterItems") or []
            out[code(tid)] = {"bench": [(it["id"], it.get("position")) for it in items if it.get("status") == "RESERVE"],
                              "minors": [(it["id"], it.get("position")) for it in items if it.get("status") == "MINORS"]}
    except Exception as e:   # an answer that can't be read too: the live scores don't wait for the bench
        print(f"  ! Fantrax rosters for period {period} failed: {e}")
        return None
    if FX.other_period(d, period):
        print(f"  ! Fantrax answered with another period's rosters when asked for period {period}: not used")
        return None
    return out if out else None


def bench_lines(bench, lookup, sk, gk, cor_est):
    """{team: {'bench': {app id: line}, 'minors': {app id: line}}}: lines of the players outside the lineup who played."""
    out = {}
    for c, b in (bench or {}).items():
        out[c] = {k: team_totals(b.get(k) or [], lookup, sk, gk, cor_est)[0]["pl"] for k in ("bench", "minors")}
    return out


def add_bench(weeks, lookup, cor_model, teams, raw_dir=None, log=print):
    """Adds bench / minors lines to saved finished weeks that don't have them yet (weeks frozen before this existed)."""
    if not raw_dir:
        with open(os.path.join(ROOT, "config", "league.json"), encoding="utf-8") as f:
            raw_dir = os.path.join(ROOT, *json.load(f).get("rawFolder", "raw/2026-27").split("/"), "weekly")
    cor_est = cor_fn(cor_model)
    n = 0
    for w in weeks:
        path = os.path.join(raw_dir, f"week_{w['n']:02d}.json")
        if not os.path.exists(path) or API.OFFLINE:
            continue
        with open(path, encoding="utf-8") as f:
            rec = json.load(f)
        if all("bench" in t for t in rec["teams"].values()):
            continue
        bench = period_bench(w["n"], teams)
        if not bench:
            continue
        sk, gk = range_stats(rec["from"], rec["to"], max_age_days=3650 if rec.get("final") else 0.25)
        if not sk:
            continue
        if rec.get("cor") == "pbp":
            count_cor(sk, rec["from"], rec["to"])
        for c, b in bench_lines(bench, lookup, sk, gk, cor_est).items():
            if c in rec["teams"]:
                rec["teams"][c].update(b)
        with open(path, "w", encoding="utf-8") as f:
            json.dump(rec, f, separators=(",", ":"), sort_keys=True)
        n += 1
    if n:
        log(f"Lineup regrets: bench lines added to {n} saved week(s)")


# ----------------------------------------------------------------------------- live game day
def _sec(t):
    try:
        m, s = str(t).split(":")
        return int(m) * 60 + int(s)
    except Exception:
        return 0


def _fresh(url, key):
    return API.get(url, key, max_age_days=0)


def live_game(gid):
    """Per-player lines for one started game from the live feeds. Skaters: g a pim sog stp hit blk tk cor;
    goalies: w ga sa sho toi. Cor is counted from the play-by-play (tools/pbp_cor.py), the same way the finished
    days are, so the number a player has at the final horn stays the next morning. "home" = {player: 1 home, 0 road},
    "gs" = the goalies who started."""
    box = _fresh(f"{API.WEB}/gamecenter/{gid}/boxscore", f"live_box_{gid}")
    if not box or "playerByGameStats" not in box:
        return None
    pbp = _fresh(f"{API.WEB}/gamecenter/{gid}/play-by-play", f"live_pbp_{gid}") or {}
    final = box.get("gameState") in DONE
    away_id, home_id = (pbp.get("awayTeam") or box.get("awayTeam") or {}).get("id"), (pbp.get("homeTeam") or box.get("homeTeam") or {}).get("id")
    sk, gk, team_of, home, gs = {}, {}, {}, {}, set()
    for side, tid in (("awayTeam", away_id), ("homeTeam", home_id)):
        st = box["playerByGameStats"].get(side) or {}
        for grp in ("forwards", "defense"):
            for r in st.get(grp, []):
                if _sec(r.get("toi")) <= 0:
                    continue
                team_of[r["playerId"]] = tid
                home[r["playerId"]] = 1 if side == "homeTeam" else 0
                sk[r["playerId"]] = {"gp": 1, "g": r.get("goals") or 0, "a": r.get("assists") or 0, "pim": r.get("pim") or 0,
                                     "sog": r.get("sog") or 0, "stp": 0, "hit": r.get("hits") or 0, "blk": r.get("blockedShots") or 0,
                                     "tk": r.get("takeaways") or 0, "cor": None}
        played = [g for g in st.get("goalies", []) if _sec(g.get("toi")) > 0]
        for g in played:
            home[g["playerId"]] = 1 if side == "homeTeam" else 0
            if g.get("starter"):
                gs.add(g["playerId"])
            ga = g.get("goalsAgainst") or 0
            gk[g["playerId"]] = {"gp": 1, "w": 1 if g.get("decision") == "W" else 0, "ga": ga, "sa": g.get("shotsAgainst") or 0,
                                 "sho": 1 if final and ga == 0 and len(played) == 1 else 0, "toi": _sec(g.get("toi")) / 60.0,
                                 "svs": g.get("saves")}
    # special-teams points: a goal scored with more players on the ice than the other side is a PP goal, fewer = SH
    plays = pbp.get("plays") or []
    for e in plays:
        if e.get("typeDescKey") != "goal" or (e.get("periodDescriptor") or {}).get("periodType") == "SO":
            continue
        sc, d = str(e.get("situationCode") or ""), e.get("details") or {}
        if len(sc) != 4 or not sc.isdigit():
            continue
        away_n, home_n = int(sc[0]) + int(sc[1]), int(sc[2]) + int(sc[3])
        mine, theirs = (away_n, home_n) if d.get("eventOwnerTeamId") == away_id else (home_n, away_n)
        if mine == theirs:
            continue
        for k in ("scoringPlayerId", "assist1PlayerId", "assist2PlayerId"):
            if d.get(k) in sk:
                sk[d[k]]["stp"] += 1
    # Cor: on-ice shot attempts for minus against at 5-on-5 and with a goalie pulled (tools/pbp_cor.py), with the
    # skaters on the ice from the shift charts, or from the NHL's HTML play-by-play report when it has no shift charts
    res = None
    try:
        sd = _fresh(f"{API.STATS}/shiftcharts?cayenneExp=gameId={gid}", f"live_shifts_{gid}")
        rows = (sd or {}).get("data") or []
        html = None
        if sum(1 for r in rows if r.get("typeCode") == 517) <= 40:
            html = PC._text(PC.html_url(gid), f"live_html_{gid}", max_age_days=0)
        res = PC.game_cor(gid, pbp, rows, html, regular=(pbp.get("gameType") or box.get("gameType")) != 3) if pbp.get("rosterSpots") else None
    except Exception:
        res = None
    if res:
        for pid in sk:
            sk[pid]["cor"] = res[1].get(pid, 0)
    return {"sk": sk, "gk": gk, "cor": bool(res), "home": home, "gs": gs}


def live_day(day, cache=None, now=None):
    """Everything started on one NHL game day: per-player lines plus the state of each game. `cache` (a dict kept by
    the long-running live job) holds finished games so they are not downloaded again every few minutes; a game is
    re-read for 20 minutes after it goes final, because the scorers still correct things.
    "gl" = every player's line so far tonight, {NHL id: row} in the game-log format of tools/research/game_log.py
    without the day: skaters [team, opponent, home, g, a, pim, sog, stp, hit, blk, tk, cor], goalies [team, opponent,
    home, started, w, ga, sa, sho, minutes] (the app scores its own lineups from them between nightly builds)."""
    d = _fresh(f"{API.WEB}/score/{day}", f"live_score_{day}")
    games, left, sk, gk, cor_ok, gl = [], {}, {}, {}, True, {}
    now = now or now_utc()
    for g in (d or {}).get("games", []):
        if g.get("gameType") not in (2, 3):
            continue
        a, h, st = g["awayTeam"]["abbrev"], g["homeTeam"]["abbrev"], g.get("gameState")
        if g.get("gameScheduleState") not in (None, "OK"):   # postponed / cancelled: not happening today
            continue
        row = {"id": g["id"], "a": a, "h": h, "as": g["awayTeam"].get("score"), "hs": g["homeTeam"].get("score"),
               "start": g.get("startTimeUTC"), "st": "final" if st in DONE else "live" if st in STARTED else "pre"}
        if st in STARTED:
            pd, ck = g.get("periodDescriptor") or {}, g.get("clock") or {}
            per = pd.get("number") or 1
            if st in DONE:
                frac = 0.0
                row["note"] = "Final" + ("/OT" if pd.get("periodType") == "OT" else "/SO" if pd.get("periodType") == "SO" else "")
            else:
                elapsed = min(60.0, (min(per, 3) - 1) * 20 + (20 - (ck.get("secondsRemaining") or 0) / 60.0)) if per <= 3 else 60.0
                frac = max(0.0, round(1 - elapsed / 60.0, 3))
                row["note"] = ("OT" if per == 4 else "SO" if per > 4 else f"P{per}") + (" int" if ck.get("inIntermission") else f" {ck.get('timeRemaining', '')}".rstrip())
            left[a] = left[h] = frac
            c = cache.get(g["id"]) if cache is not None else None
            if st in DONE and c and (now - c["final_at"]).total_seconds() > 1200 and (c["at"] - c["final_at"]).total_seconds() > 900:
                lg = c["lg"]
            else:
                lg = live_game(g["id"])
                if cache is not None and lg and st in DONE:
                    cache[g["id"]] = {"lg": lg, "at": now, "final_at": c["final_at"] if c else now}
            if lg:
                sk.update(lg["sk"]); gk.update(lg["gk"]); cor_ok = cor_ok and lg["cor"]
                row["box"] = True
                hm = lg.get("home") or {}
                for pid, x in lg["sk"].items():
                    t, o = (h, a) if hm.get(pid) else (a, h)
                    gl[str(pid)] = [t, o, 1 if hm.get(pid) else 0] + [x[k] for k in ("g", "a", "pim", "sog", "stp", "hit", "blk", "tk")] + [round(x["cor"] or 0, 1)]
                for pid, x in lg["gk"].items():
                    t, o = (h, a) if hm.get(pid) else (a, h)
                    gl[str(pid)] = [t, o, 1 if hm.get(pid) else 0, 1 if pid in (lg.get("gs") or ()) else 0] + [x[k] for k in ("w", "ga", "sa", "sho")] + [round(x["toi"], 1)]
        games.append(row)
    return {"date": str(day), "games": games, "left": left, "sk": sk, "gk": gk, "cor": cor_ok, "gl": gl}


# ----------------------------------------------------------------------------- team totals
def team_totals(lineup, lookup, sk, gk, cor_est, live=None):
    """lineup: [(fantrax id, slot position)]. lookup(fantrax id) -> (app id, NHL id, is_goalie, is_defense) or None.
    Adds the live game-day lines (if any) on top of the finished days."""
    lsk, lgk = (live or {}).get("sk") or {}, (live or {}).get("gk") or {}
    tot, pl, on = {k: 0.0 for k in TOT_KEYS}, {}, []
    for fid, slot in lineup:
        who = lookup(fid)
        if not who or not who[1]:
            continue
        pid, nhl, is_g, is_d = who
        if is_g:
            h, lv = gk.get(nhl), lgk.get(nhl)
            if not ((h and h["gp"]) or lv):
                continue
            line, svx = [0, 0, 0, 0, 0, 0.0], 0
            for src in (h, lv):
                if src and src["gp"]:
                    for i, k in enumerate(("gp", "w", "ga", "sa", "sho", "toi")):
                        line[i] += src[k]
                    if src.get("svs") is not None:
                        svx += src["svs"] - (src["sa"] - src["ga"])
            tot["W"] += line[1]; tot["GA"] += line[2]; tot["SA"] += line[3]; tot["SHO"] += line[4]
            tot["GGP"] += line[0]; tot["GTOI"] += line[5]; tot["SVx"] += svx
            line[5] = round(line[5], 1)
            if svx:   # his own SVx as a 7th field, so his save % is saves / shots like the team's (U.gSv)
                line.append(svx)
        else:
            h, lv = sk.get(nhl), lsk.get(nhl)
            if not ((h and h["gp"]) or lv):
                continue
            line = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.0]
            if h and h["gp"]:
                for i, k in enumerate(("gp", "g", "a", "pim", "sog", "stp", "hit", "blk", "tk")):
                    line[i] += h[k]
                line[9] += cor_est(h)
            if lv:
                for i, k in enumerate(("gp", "g", "a", "pim", "sog", "stp", "hit", "blk", "tk")):
                    line[i] += lv[k]
                line[9] += lv["cor"] or 0.0
            if slot == "D" or (slot is None and is_d):   # Pt-D counts points from the D slots
                tot["PtD"] += line[1] + line[2]
            for k, v in zip(("G", "A", "PIM", "SOG", "STP", "Hit", "Blk", "Tk", "Cor"), line[1:]):
                tot[k] += v
            tot["GA2"] += 2 * line[1] + line[2]; tot["SGP"] += line[0]
            line[9] = round(line[9], 1)
        if lv:
            on.append(pid)
        pl[pid] = line
    return {"tot": {k: round(v, 2) for k, v in tot.items()}, "pl": pl, "active": [lookup(f)[0] for f, _ in lineup if lookup(f)]}, on


# ----------------------------------------------------------------------------- the week in progress
def current_week(weeks, now):
    cur = [w for w in weeks if w.get("lock") and dt.datetime.fromisoformat(w["lock"]) <= now]
    return cur[-1] if cur else None


def scoreboard(weeks, lookup, cor_model, teams, snap=None, now=None, log=print, cache=None):
    """Category totals so far in the fantasy week being played (None before the first lock). `cache` = a dict the
    long-running live job passes in to reuse lineups and finished games between passes."""
    now = now or now_utc()
    w = current_week(weeks, now)
    if not w:
        if weeks and not any(x.get("lock") for x in weeks):
            log("  ! Scoreboard: no lineup-lock times on the weeks (Fantrax periods missing), so no week can be scored")
        return None
    cor_est = cor_fn(cor_model)
    day = game_day(now)
    last_done = min(dt.date.fromisoformat(w["end"]), day - dt.timedelta(days=1))   # finished days: exact stats
    start = dt.date.fromisoformat(w["start"])
    est = None
    if cache is not None and cache.get("lineups", {}).get("n") == w["n"]:   # locked for the week: one download is enough
        lineups = cache["lineups"]["v"]
    else:
        lineups = period_lineups(w["n"], teams, snap)
        if cache is not None and lineups:
            cache["lineups"] = {"n": w["n"], "v": lineups}
        kept = (cache or {}).get("kept") or {}
        if not lineups and kept.get("n") == w["n"]:   # Fantrax failed, but an earlier run read them (tried again next pass)
            lineups = kept["v"]
        if not lineups:   # this week's lineups can't be read: each team's last locked lineup, as an estimate
            p0, lu0 = last_lineups(snap)
            if lu0 and p0 < w["n"]:
                lineups, est = lu0, {"period": p0, "fetched": (snap or {}).get("fetched")}
                log(f"  ! Scoreboard: no Fantrax lineups for period {w['n']}; estimating with each team's period {p0} lineup")
    base = {"week": w["n"], "from": w["start"], "to": None, "asOf": now.isoformat(timespec="minutes"), "test": bool(os.environ.get("DP_NOW")),
            "period": w["n"], "final": day > dt.date.fromisoformat(w["end"]), "live": None, "teams": {},
            "corNote": "Cor counted from NHL play-by-play (on-ice shot attempts at 5-on-5 and with a goalie pulled); Fantrax's own count can differ by a little"}
    if est:
        base["est"] = est
    if not lineups:
        log(f"  ! Scoreboard: no {'locked lineups from the league server' if (snap or {}).get('source') == 'league-server' else 'Fantrax lineups'} for period {w['n']}")
        return base
    sk, gk = {}, {}
    if last_done >= start:
        sk, gk = range_stats(w["start"], str(last_done), max_age_days=0.25 if base["final"] else 0.02)
        span, whole = (w["start"], str(last_done)), (cache or {}).get("whole") or {}
        if not all_reports(sk, gk) and (sk or gk or whole.get("span") == span):   # (neither: no games yet this week)
            if whole.get("span") == span:   # what this run read earlier tonight, when every report was there
                sk, gk = whole["v"]
            else:
                base["gap"] = [k for k, there in (("skater numbers", bool(sk)), ("hits, blocks and takeaways", not sk or any(h["hit"] for h in sk.values())), ("goalie numbers", bool(gk))) if not there]
                log(f"  ! Scoreboard: one of the NHL's reports for {span[0]}..{span[1]} came back empty: {', '.join(base['gap']) or 'ice time'} missing until it is there")
        elif sk and cache is not None:
            cache["whole"] = {"span": span, "v": (sk, gk)}
        base["to"] = str(last_done)
        base["cor"] = count_cor(sk, w["start"], str(last_done), day)
    live = None
    if start <= day <= dt.date.fromisoformat(w["end"]) and not API.OFFLINE:
        try:
            live = live_day(day, cache.setdefault("games", {}) if cache is not None else None, now)
        except Exception as e:   # the live feeds are a bonus: never lose the finished days over them
            log(f"  ! Scoreboard: live feeds failed ({e}); showing finished days only")
            live = None
        if live and not live["games"]:
            live = None
    on_all = []
    for code, lu in lineups.items():
        t, on = team_totals(lu, lookup, sk, gk, cor_est, live)
        base["teams"][code] = t
        on_all += on
    if live:
        base["live"] = {"date": live["date"], "games": live["games"], "left": live["left"], "on": sorted(set(on_all)),
                        "corEst": True, "corOk": live["cor"], "gl": live.get("gl") or {}}
        sg = starting_goalies(live, now, cache, log)
        if sg:
            base["live"]["sg"] = sg
        if live["games"] and all(g["st"] == "final" for g in live["games"]) and live["date"] == w["end"]:
            base["final"] = True
    if base.get("gap"):   # a week without its hits or goalies isn't anybody's result yet
        base["final"] = False
    n_live = sum(1 for g in (live or {}).get("games", []) if g["st"] == "live")
    log(f"Scoreboard: week {w['n']} {w['start']}..{base['to'] or '-'}" + (f" + live {live['date']} ({len(live['games'])} games, {n_live} in progress)" if live else "") +
        ": " + ", ".join(f"{c} {int(t['tot']['SGP'])} skater GP" for c, t in list(base["teams"].items())[:4]) + " …")
    return base


SG_EVERY = 30 * 60   # seconds between reads of the starting-goalies page


def starting_goalies(live, now, cache, log=print):
    """Tonight's listed starting goalies (Daily Faceoff) and the day's history of listings, {NHL team: [[first seen
    (UTC), goalie, "C" confirmed / "L" likely / "" not yet, NHL id], ...]}, the last entry being the current one
    (tools/research/starting_goalies.py). Only the long-running live job reads the page (cache is its dict), at most
    every SG_EVERY seconds and only while one of the day's games is still to start; other passes keep what it had."""
    if cache is None:
        return None
    st = cache.setdefault("sg", {})
    if st.get("date") != live["date"]:
        st.clear()
        st.update({"date": live["date"], "hist": {}, "at": None})
    if any(g["st"] == "pre" for g in live["games"]) and (st["at"] is None or (now - st["at"]).total_seconds() >= SG_EVERY):
        st["at"] = now
        try:
            sys.path.insert(0, os.path.join(HERE, "research"))
            import starting_goalies as SG
            if "players" not in cache:
                cache["players"] = SG.published_players()
            cur = SG.listings(live["date"], cache["players"], log=log)
        except Exception as e:   # a bonus: never lose the scoreboard over it
            log(f"  ! starting goalies: {e}")
            cur = None
        if cur:
            playing = {t for g in live["games"] if g["st"] != "pre" for t in (g["a"], g["h"])}
            st["hist"] = SG.merge(st["hist"], {t: v for t, v in cur.items() if t not in playing}, f"{now:%Y-%m-%dT%H:%MZ}")
    return st["hist"] or None


# ----------------------------------------------------------------------------- finished weeks
def all_reports(sk, gk):
    """Whether every NHL report of these days came. One that comes back empty reads as days without a single hit, block and
    takeaway (or without goalies): a week counted from it would be kept for good (history), so it is asked for again."""
    return bool(gk) and all(any(h.get(k) for h in sk.values()) for k in ("hit", "toi"))


def history(weeks, lookup, cor_model, teams, snap=None, now=None, raw_dir=None, log=print):
    """[{n, from, to, final, teams: {code: totals}}] for every finished week. A week's file is recomputed until three
    days after it ends (stat corrections), then frozen. A frozen file from before Cor was counted from play-by-play
    (no "cor" field) or from before goalie saves were kept (no "svx" field) is recomputed once."""
    now = now or now_utc()
    cur = current_week(weeks, now)
    if not cur:
        return []
    day = game_day(now)
    cor_est = cor_fn(cor_model)
    if not raw_dir:
        with open(os.path.join(ROOT, "config", "league.json"), encoding="utf-8") as f:
            raw_dir = os.path.join(ROOT, *json.load(f).get("rawFolder", "raw/2026-27").split("/"), "weekly")
    out = []
    for w in weeks:
        end = dt.date.fromisoformat(w["end"])
        if not w.get("lock") or end >= day or w["n"] > cur["n"]:
            continue
        path = os.path.join(raw_dir, f"week_{w['n']:02d}.json")
        rec = None
        if os.path.exists(path):
            with open(path, encoding="utf-8") as f:
                rec = json.load(f)
        if not (rec and rec.get("final") and rec.get("cor") and rec.get("svx")) and not API.OFFLINE:
            lineups, bench = period_lineups(w["n"], teams, snap), None
            if not lineups and rec and (day - end).days >= 3 and stored_lineups(raw_dir, w["n"]):
                # Fantrax can't be read (no API key): the 3-day re-count, for NHL stat corrections, runs from the locked
                # lineups this record kept when it was first counted (site ids "*abc*" -> Fantrax ids; slot from the
                # player's position, as the nightly snapshot's ids are counted; Weeks 10-11 re-counted this way match
                # the Fantrax-slot count exactly), the bench and minors likewise
                lineups = stored_lineups(raw_dir, w["n"])
                bench = {c: {k: [(a.strip("*"), None) for a in (t.get(k) or {})] for k in ("bench", "minors")} for c, t in rec["teams"].items()}
            if lineups:
                sk, gk = range_stats(w["start"], w["end"], max_age_days=0.25)
                if sk and not all_reports(sk, gk):
                    log(f"  ! Weekly history: one of the NHL's reports for week {w['n']} came back empty: {'the last count stays' if rec else 'not counted'} until it is there")
                elif sk:
                    rec = {"n": w["n"], "from": w["start"], "to": w["end"], "final": (day - end).days >= 3,
                           "computed": now.isoformat(timespec="minutes"), "cor": count_cor(sk, w["start"], w["end"], day), "svx": True,
                           "teams": {c: team_totals(lu, lookup, sk, gk, cor_est)[0] for c, lu in lineups.items()}}
                    if bench is not None:
                        rec["lineups"] = "stored"
                    for c, b in bench_lines(bench if bench is not None else period_bench(w["n"], teams), lookup, sk, gk, cor_est).items():
                        if c in rec["teams"]:
                            rec["teams"][c].update(b)
                    os.makedirs(raw_dir, exist_ok=True)
                    with open(path, "w", encoding="utf-8") as f:
                        json.dump(rec, f, separators=(",", ":"), sort_keys=True)
        if rec:
            out.append({"n": rec["n"], "from": rec["from"], "to": rec["to"], "final": bool(rec.get("final")),
                        "cor": rec.get("cor") or "model", "teams": {c: t["tot"] for c, t in rec["teams"].items()}})
    if out:
        log(f"Weekly history: {len(out)} finished weeks ({sum(1 for x in out if x['final'])} frozen) in {os.path.relpath(raw_dir, ROOT)}")
    return out


def stored_lineups(raw_dir, n):
    """The locked lineups a finished week's record (week_NN.json) kept when it was counted, as [(Fantrax id, None)]
    (slot from the player's position): what the re-counts use when Fantrax can't be read (no API key)."""
    path = os.path.join(raw_dir, f"week_{n:02d}.json")
    if not os.path.exists(path):
        return None
    with open(path, encoding="utf-8") as f:
        rec = json.load(f)
    T = rec.get("teams") or {}
    if not T or not all(t.get("active") for t in T.values()):
        return None
    return {c: [(a.strip("*"), None) for a in t["active"]] for c, t in T.items()}


def week_days(w, lookup, cor_model, teams, snap=None, raw_dir=None, now=None, freeze_after=3, log=print):
    """Each day's category totals for every team's locked lineup in one fantasy week (single-day NHL reports), for the
    day-by-day flow of each matchup: {"n", "days": {date: {team code: totals}}}, saved in raw/<season>/weekly/
    days_NN.json. Every day of the week is re-read until the week itself is `freeze_after` days past its end, the same
    rule as the week's totals in history(), so a stat correction (a hit moved from one player to another) reaches both
    and the days keep adding up to the week; then the days are kept. Days with no NHL games simply have no entry."""
    now = now or now_utc()
    today = game_day(now)
    if not raw_dir:
        with open(os.path.join(ROOT, "config", "league.json"), encoding="utf-8") as f:
            raw_dir = os.path.join(ROOT, *json.load(f).get("rawFolder", "raw/2026-27").split("/"), "weekly")
    path = os.path.join(raw_dir, f"days_{w['n']:02d}.json")
    rec = {"n": w["n"], "days": {}}
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            rec = json.load(f)
    cor_est = cor_fn(cor_model)
    end = dt.date.fromisoformat(w["end"])
    d, last = dt.date.fromisoformat(w["start"]), min(end, today - dt.timedelta(days=1))
    week_open = (today - end).days <= freeze_after   # history() freezes the week's totals after this too
    redo = week_open or not rec.get("cor")   # a file from before Cor was counted from play-by-play: once more
    lineups, changed, mode = None, False, None
    while d <= last and not API.OFFLINE:
        key = str(d)
        if key not in rec["days"] or redo:
            if lineups is None:
                lineups = period_lineups(w["n"], teams, snap) or stored_lineups(raw_dir, w["n"]) or {}
            if not lineups:
                break
            if mode is None:   # the same rule as the week's totals: counted Cor only if every day of it is counted
                mode = "pbp" if PC.days_counted(w["start"], str(last), today) else "model"
            sk, gk = range_stats(key, key, max_age_days=0.25)
            if all_reports(sk, gk):
                if mode == "pbp":
                    PC.apply(sk, key, key, today)
                rec["days"][key] = {c: team_totals(lu, lookup, sk, gk, cor_est)[0]["tot"] for c, lu in lineups.items()}
                changed = True
        d += dt.timedelta(days=1)
    if changed and redo and d > last:
        rec["cor"] = mode
    # goalie saves (SVx, see TOT_KEYS) for days saved before they were kept: one goalie report a day, nothing else re-read
    if not rec.get("svx") and rec["days"] and not API.OFFLINE:
        if lineups is None:
            lineups = period_lineups(w["n"], teams, snap) or {}
        if lineups:
            for key, day in rec["days"].items():
                if all("SVx" in t for t in day.values()):
                    continue
                gk = goalie_rows(API.range_report("goalie", "summary", key, key, max_age_days=0.25))
                for c, lu in lineups.items():
                    if c in day:
                        day[c]["SVx"] = team_totals(lu, lookup, {}, gk, cor_est)[0]["tot"]["SVx"]
            rec["svx"] = True
            changed = True
    if changed:
        rec["days"] = dict(sorted(rec["days"].items()))
        os.makedirs(raw_dir, exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            json.dump(rec, f, separators=(",", ":"), sort_keys=True)
    return rec if rec["days"] else None


# ----------------------------------------------------------------------------- standalone (live Action)
def _published():
    """Players, weeks and the Cor model from the published data file, so the live job needs no full build."""
    with open(os.path.join(ROOT, "data", "league.js"), encoding="utf-8") as f:
        src = f.read()
    meta = json.loads(re.search(r"DP\.meta=(\{.*?\});\n", src, re.S).group(1))
    players = json.loads(re.search(r"DP\.players=(\[.*?\]);\n", src, re.S).group(1))
    by_fid = {p["id"].strip("*"): (p["id"], p.get("nhl"), p.get("pos") == "G", p.get("pos") == "D") for p in players}
    with open(os.path.join(ROOT, "config", "league.json"), encoding="utf-8") as f:
        raw = json.load(f).get("rawFolder", "raw/2026-27")
    snap_path = os.path.join(ROOT, *raw.split("/"), "fantrax", "snapshot.json")
    snap = {}
    if os.path.exists(snap_path):
        with open(snap_path, encoding="utf-8") as f:
            snap = json.load(f)
    return meta, by_fid, snap


def _write_if_changed(sc, out):
    prev = None
    if os.path.exists(out):
        try:
            with open(out, encoding="utf-8") as f:
                prev = json.load(f)
        except Exception:
            prev = None
    if prev is not None and {k: v for k, v in prev.items() if k != "asOf"} == {k: v for k, v in sc.items() if k != "asOf"}:
        return False
    with open(out, "w", encoding="utf-8") as f:
        json.dump(sc, f, separators=(",", ":"))
    return True


def next_puck_drop(sc, now):
    """Start time of the next NHL game that hasn't begun: tonight's from the scoreboard, otherwise from the schedule."""
    starts = []
    for g in ((sc or {}).get("live") or {}).get("games") or []:
        if g["st"] == "pre" and g.get("start"):
            try:
                starts.append(dt.datetime.fromisoformat(g["start"].replace("Z", "+00:00")))
            except ValueError:
                pass
    if not starts:
        day = game_day(now)
        d = API.get(f"{API.WEB}/schedule/{day}", f"live_sched_{day}", max_age_days=0.02) or {}
        for wk in d.get("gameWeek", []):
            for g in wk.get("games", []):
                if g.get("gameType") in (2, 3) and g.get("gameScheduleState") in (None, "OK") and g.get("gameState") in ("FUT", "PRE") and g.get("startTimeUTC"):
                    try:
                        t = dt.datetime.fromisoformat(g["startTimeUTC"].replace("Z", "+00:00"))
                    except ValueError:
                        continue
                    if t > now - dt.timedelta(minutes=20):
                        starts.append(t)
    return min(starts) if starts else None


def plan(sc, now, horizon=9 * 3600):
    """What the live job should do after a pass: ('poll', 0) while games are on or about to start, ('wait', s) until
    the next puck drop if that is within `horizon` seconds, else ('done', 0)."""
    if any(g["st"] == "live" for g in ((sc or {}).get("live") or {}).get("games") or []):
        return "poll", 0
    nxt = next_puck_drop(sc, now)
    if nxt is None:
        return "done", 0
    wait = (nxt - now).total_seconds() - 240   # be there four minutes before the puck drops
    if wait <= 0:
        return "poll", 0   # about to start (or started and the feed hasn't flipped to LIVE yet)
    return ("wait", wait) if wait <= horizon else ("done", 0)


def redispatch(log=print, wf=None):
    """Start a run of a workflow in this repository (GitHub allows that with the job's own token): this job's
    successor on nights that outlast one run, or the alerts job as an hourly heartbeat."""
    repo, token = os.environ.get("GITHUB_REPOSITORY"), os.environ.get("GH_TOKEN")
    if not (repo and token):
        return False
    import urllib.request
    wf = wf or os.environ.get("DP_LIVE_WORKFLOW", "live-score.yml")
    req = urllib.request.Request(f"https://api.github.com/repos/{repo}/actions/workflows/{wf}/dispatches",
                                 data=json.dumps({"ref": os.environ.get("DP_LIVE_REF", "main")}).encode(), method="POST",
                                 headers={"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json", "User-Agent": API.UA})
    for i in range(3):   # the live job's successor depends on it: without one the next start is hours away
        try:
            urllib.request.urlopen(req, timeout=30).read()
            log(f"Started a run of {wf}.")
            return True
        except Exception as e:
            log(f"  ! could not start a run of {wf}: {e}")
            if i < 2:
                time.sleep(5 * (i + 1))
    return False


def session(out, publish=None, every=180, budget=5.3 * 3600, horizon=9 * 3600, log=print):
    """Stay up for the game night: score, publish when something changed, sleep, repeat. GitHub's scheduler fires
    this repository's jobs hours apart, so one run has to cover the evening instead of counting on the next one."""
    import subprocess
    import deadline_eve as DE
    meta, by_fid, snap = _published()
    t0, cache, passes, pushes, beat = time.time(), {}, 0, 0, time.time()
    try:   # the day's starting-goalie listings seen by the last run carry over (the live file holds them), and so do
        with open(out, encoding="utf-8") as f:   # this week's locked lineups, for a run that can't read Fantrax
            last = json.load(f) or {}
        cache["kept"] = kept_lineups(last, snap.get("teams"))
        lv = last.get("live") or {}
        if lv.get("sg") and lv.get("date"):
            cache["sg"] = {"date": lv["date"], "hist": lv["sg"], "at": None}
    except Exception:
        pass
    # The site's own data refresh is scheduled too, so it can start many hours after the last game. When this run
    # has watched games go final, it starts that refresh itself once the night is over (after `settle` seconds, while
    # the scorers finish their corrections). One refresh per run, and none from a run that saw no game in progress.
    refresh_wf = os.environ.get("DP_REFRESH_WORKFLOW", "refresh-data.yml")
    settle = float(os.environ.get("DP_REFRESH_SETTLE", 20 * 60))
    live_on, over_at, refreshed = None, None, not refresh_wf
    fx_path = os.path.join(os.path.dirname(os.path.abspath(out)), "fx.json") if out else None
    fx_last = -FX_EVERY
    wj_path = os.path.join(os.path.dirname(fx_path), "wjc.json") if out else None   # the World Juniors' scores, only while they are on
    wj_last, wj_new, whole = -WJC_EVERY, False, bool(out) and os.path.exists(out)   # whole: is what was published last still all here?

    def refresh(why):
        nonlocal refreshed
        refreshed = True
        log(f"{why}: starting the site's data refresh.")
        redispatch(log, refresh_wf)

    # the trade deadline's night: a refresh about 40 minutes before it, for the hometown discount (tools/deadline_eve.py;
    # its own workflow does this too, when GitHub starts it in time)
    with open(os.path.join(ROOT, "config", "league.json"), encoding="utf-8") as f:
        deadline = json.load(f)
    eve = bool(refresh_wf)

    while True:
        now = now_utc()
        if time.time() - beat > 55 * 60:   # while this run is up, it is the clock GitHub's scheduler isn't: nudge the
            beat = time.time()             # alerts job about once an hour so lock reminders go out on time
            redispatch(log, "alerts.yml")
        try:
            sc = scoreboard(meta["weeks"], by_fid.get, meta["corModel"], snap.get("teams") or {}, snap, now=now, log=lambda m: None, cache=cache)
        except Exception as e:   # one bad download must not end the night
            log(f"  ! pass failed: {e}")
            sc = None
        passes += 1
        fx_new = False
        if fx_path and time.time() - fx_last >= FX_EVERY:   # fresh Fantrax rosters for the site (with a key only)
            fx_last = time.time()
            fx_new = fx_refresh(fx_path, snap, now, log=log)
            if fx_new:
                log(f"{now:%H:%M:%S}Z Fantrax rosters for the site -> changed")
        sc_new = sc is not None and bool(out) and _write_if_changed(sc, out)
        if sc_new:
            games = ((sc.get("live") or {}).get("games")) or []
            log(f"{now:%H:%M:%S}Z week {sc['week']}: {sum(1 for g in games if g['st'] == 'live')} live, {sum(1 for g in games if g['st'] == 'final')} final, {sum(1 for g in games if g['st'] == 'pre')} to start -> changed")
        if publish and (sc_new or fx_new):
            r = subprocess.run(publish, shell=True)   # (tools/live_publish.sh stops a push that hangs)
            pushes += r.returncode == 0
            whole = r.returncode == 0
            if r.returncode != 0:
                log("  ! publish failed (will retry on the next change)")
                # remove what changed, so the next pass counts it as a change and publishes again (only what changed:
                # a score.json removed with it could be missing from the next publish if that pass can't score)
                for f in (out if sc_new else None, fx_path if fx_new else None):
                    try:
                        if f:
                            os.remove(f)
                    except OSError:
                        pass
                if fx_new:
                    fx_last = -FX_EVERY
        # the World Juniors' scores of the day, once the scoreboard's own part is out. They are published by themselves only
        # on top of what is out already (never without the scores), and a publish that failed is tried again a reading later
        if wj_path and time.time() - wj_last >= WJC_EVERY:
            wj_last = time.time()
            wj_new = wjc_refresh(wj_path, now, log=log) or wj_new
            if wj_new and publish and whole:
                wj_new = subprocess.run(publish, shell=True).returncode != 0
                log(f"{now:%H:%M:%S}Z World Juniors scores -> " + ("not published, tried again later" if wj_new else "published"))
        left_dl = DE.minutes_left(deadline, now) if eve else None
        if left_dl is not None and 0 < left_dl <= DE.BEFORE:
            eve = False
            log(f"{left_dl:.0f} minutes to the trade deadline: starting the site's data refresh.")
            redispatch(log, refresh_wf)
        lv = (sc or {}).get("live") or {}
        games = lv.get("games") or []
        if any(g["st"] == "live" for g in games):
            live_on, over_at = lv.get("date"), None
        elif live_on and over_at is None and not refreshed and games and (lv.get("date") != live_on or all(g["st"] == "final" for g in games)):
            over_at = time.time()   # every game of the night is final (or the NHL's game day has rolled over)
            log(f"{now:%H:%M}Z the night's last game is over.")
        if over_at is not None and not refreshed and time.time() - over_at >= settle:
            refresh("Games final")
        try:
            what, wait = plan(sc, now, horizon)
        except Exception as e:
            log(f"  ! schedule lookup failed: {e}")
            what, wait = "poll", 0
        left = budget - (time.time() - t0)
        if what == "done":
            if over_at is not None and not refreshed:
                time.sleep(max(0, min(settle - (time.time() - over_at), left - 30)))
                refresh("Games final")
            log(f"No game on, and none starting within {horizon / 3600:.0f} hours ({passes} passes, {pushes} published).")
            return 0
        if left <= 60:
            log(f"Out of time for this run ({passes} passes, {pushes} published).")
            if over_at is not None and not refreshed:
                refresh("Games final")
            redispatch(log)
            return 0
        nap = every if what == "poll" else min(wait, 1800)   # long waits in half-hour steps, re-checking the schedule
        if what == "wait" and wjc_on(now):   # half an hour is long for a World Juniors score
            nap = min(nap, WJC_EVERY)
        if over_at is not None and not refreshed:
            nap = min(nap, max(5, settle - (time.time() - over_at)))
        if left_dl is not None and left_dl > DE.BEFORE:   # be awake for the refresh before the trade deadline
            nap = min(nap, (left_dl - DE.BEFORE) * 60 + 5)
        if what == "wait" and (passes == 1 or wait < 1900):
            log(f"{now:%H:%M}Z next puck drop in {wait / 60 + 4:.0f} min: waiting.")
        time.sleep(max(5, min(nap, left - 30)))


def main(argv):
    out = argv[argv.index("--out") + 1] if "--out" in argv else None
    if "--session" in argv:
        pub = argv[argv.index("--publish") + 1] if "--publish" in argv else None
        with open(os.path.join(ROOT, "config", "league.json"), encoding="utf-8") as f:
            cfg = json.load(f).get("live") or {}
        return session(out, pub, every=float(os.environ.get("DP_LIVE_EVERY", cfg.get("everySeconds", 180))),
                       budget=float(os.environ.get("DP_LIVE_BUDGET", 5.3 * 3600)), horizon=float(cfg.get("waitHours", 9)) * 3600)
    meta, by_fid, snap = _published()
    sc = scoreboard(meta["weeks"], by_fid.get, meta["corModel"], snap.get("teams") or {}, snap)
    if sc is None:
        print("No week has locked yet: nothing to score.")
        return 0
    if out:
        if not _write_if_changed(sc, out):
            print("No change since the last run.")
            return 0
        print(f"wrote {out} ({os.path.getsize(out) / 1024:.0f} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
