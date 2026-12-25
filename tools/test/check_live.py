"""Checks for the live scoreboard's game-night loop (session() in tools/scoreboard.py): when it waits, when it stops,
and that it starts the site's data refresh once after the night's last game (not before, not twice, and not from a
run that saw no game in progress). Runs on a fake clock with made-up scoreboards, so no network. Exits non-zero on
failure.
    python tools/test/check_live.py
"""
import datetime as dt
import json
import os
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import scoreboard as SB  # noqa: E402

n = fails = 0


def ok(cond, msg):
    global n, fails
    n += 1
    if not cond:
        fails += 1
        print("FAIL", msg)


T0 = dt.datetime(2026, 12, 11, 3, 0, tzinfo=dt.timezone.utc)   # 10 PM Eastern


class Clock:
    def __init__(self):
        self.t = 1_000_000.0

    def time(self):
        return self.t

    def sleep(self, s):
        self.t += max(0, s)

    def now(self):
        return T0 + dt.timedelta(seconds=self.t - 1_000_000.0)


def game(st, start_min=0):
    return {"id": 1, "a": "EDM", "h": "CGY", "st": st, "start": (T0 + dt.timedelta(minutes=start_min)).isoformat().replace("+00:00", "Z")}


def run(states, env=None, budget=5.3 * 3600, every=180):
    """states: one entry per scoreboard pass, each (date, [game states]) or None for a failed pass; the last entry
    repeats. Returns (dispatched workflows with the fake time of each, log lines, fake seconds elapsed)."""
    clock, calls, lines, i = Clock(), [], [], [0]
    saved = {k: os.environ.get(k) for k in ("DP_REFRESH_WORKFLOW", "DP_REFRESH_SETTLE")}
    for k in saved:
        os.environ.pop(k, None)
    os.environ.update(env or {})

    def fake_scoreboard(*a, **k):
        st = states[min(i[0], len(states) - 1)]
        i[0] += 1
        if st is None:
            raise RuntimeError("download failed")
        date, games = st
        return {"week": 12, "teams": {}, "live": {"date": date, "games": games}}

    real = (SB._published, SB.scoreboard, SB.redispatch, SB.now_utc, SB.next_puck_drop, time.time, time.sleep)
    SB._published = lambda: ({"weeks": [], "corModel": [1]}, {}, {})
    SB.scoreboard = fake_scoreboard
    SB.redispatch = lambda log=print, wf=None: calls.append((wf or "live-score.yml", clock.t - 1_000_000.0)) or True
    SB.now_utc = clock.now
    SB.next_puck_drop = lambda sc, now: next((dt.datetime.fromisoformat(g["start"].replace("Z", "+00:00")) for g in ((sc or {}).get("live") or {}).get("games") or [] if g["st"] == "pre"), None)
    time.time, time.sleep = clock.time, clock.sleep
    try:
        SB.session(None, None, every=every, budget=budget, horizon=9 * 3600, log=lines.append)
    finally:
        SB._published, SB.scoreboard, SB.redispatch, SB.now_utc, SB.next_puck_drop, time.time, time.sleep = real
        for k, v in saved.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v
    return calls, lines, clock.t - 1_000_000.0


D = "2026-12-10"

# 1. A normal night: a game in progress for a while, then final. The refresh starts once, 20 minutes after the final.
calls, lines, el = run([(D, [game("live")])] * 3 + [(D, [game("final")])])
refresh = [c for c in calls if c[0] == "refresh-data.yml"]
ok(len(refresh) == 1, f"one refresh after the night ({calls})")
ok(refresh and refresh[0][1] >= 3 * 180 + 20 * 60 - 1, f"the refresh waits 20 minutes after the final ({refresh})")
ok(refresh and refresh[0][1] <= 3 * 180 + 20 * 60 + 5, f"... and not much longer ({refresh})")
ok(not [c for c in calls if c[0] == "live-score.yml"], "no successor run when the night ended normally")
ok(any("last game is over" in x for x in lines), "the log says the night is over")

# 2. A run that starts after every game is final (the scheduler's late start): no refresh from this run.
calls, lines, el = run([(D, [game("final"), game("final")])])
ok(not calls, f"no refresh from a run that saw no game in progress ({calls})")

# 3. Nothing on tonight at all.
calls, lines, el = run([(D, [])])
ok(not calls, "no refresh on a night without games")

# 4. Before puck drop the run waits, then follows the game, then refreshes: still exactly once.
calls, lines, el = run([(D, [game("pre", 60)]), (D, [game("pre", 60)]), (D, [game("live")]), (D, [game("live")]), (D, [game("final")])])
ok([c[0] for c in calls if c[0] != "alerts.yml"] == ["refresh-data.yml"], f"waiting for puck drop, then one refresh ({calls})")
ok([c[0] for c in calls if c[0] == "alerts.yml"] == ["alerts.yml"], f"... with the hourly nudge to the alerts job during the wait ({calls})")

# 5. Two games, one final early: no refresh until the later one is final too.
calls, lines, el = run([(D, [game("live"), game("live")]), (D, [game("final"), game("live")]), (D, [game("final"), game("live")]), (D, [game("final"), game("final")])])
refresh = [c for c in calls if c[0] == "refresh-data.yml"]
ok(len(refresh) == 1 and refresh[0][1] >= 3 * 180 + 20 * 60 - 1, f"refresh only after the last game ({refresh})")

# 6. A failed pass right after the final does not lose the refresh.
calls, lines, el = run([(D, [game("live")]), (D, [game("final")]), None, (D, [game("final")])])
ok(len([c for c in calls if c[0] == "refresh-data.yml"]) == 1, f"a failed pass does not lose the refresh ({calls})")

# 7. The game day rolls over (4 AM Eastern) while the late game was still live: the night counts as over.
calls, lines, el = run([(D, [game("live")]), ("2026-12-11", [game("pre", 14 * 60)])])
ok(len([c for c in calls if c[0] == "refresh-data.yml"]) == 1, f"rollover past a live game still refreshes ({calls})")

# 8. The night is over but the run is nearly out of time: the refresh goes early rather than not at all.
calls, lines, el = run([(D, [game("live")]), (D, [game("final")])], budget=180 + 300)
ok([c[0] for c in calls] == ["refresh-data.yml"] and calls[0][1] <= 480, f"short on time: refresh early ({calls})")
calls, lines, el = run([(D, [game("live")]), ("2026-12-11", [game("pre", 8 * 60)])], budget=180 + 300)
ok([c[0] for c in calls] == ["refresh-data.yml", "live-score.yml"], f"out of time while waiting for tomorrow: refresh, then the successor ({calls})")

# 9. Out of time while games are still on: only the successor (the night isn't over).
calls, lines, el = run([(D, [game("live")])], budget=600)
ok([c[0] for c in calls] == ["live-score.yml"], f"out of time mid-game: successor only ({calls})")

# 10. Switched off, and a shorter settle time.
calls, lines, el = run([(D, [game("live")]), (D, [game("final")])], env={"DP_REFRESH_WORKFLOW": ""})
ok(not calls, f"DP_REFRESH_WORKFLOW='' turns it off ({calls})")
calls, lines, el = run([(D, [game("live")]), (D, [game("final")])], env={"DP_REFRESH_SETTLE": "60"})
refresh = [c for c in calls if c[0] == "refresh-data.yml"]
ok(refresh and 180 + 60 - 1 <= refresh[0][1] <= 180 + 60 + 5, f"DP_REFRESH_SETTLE sets the wait ({refresh})")

# 10b. The trade deadline's night (tools/deadline_eve.py): one refresh about 40 minutes before it, from a run that polls, from
# one that is asleep until tomorrow's first game, and from none that is too early, too late or without a deadline.
import deadline_eve as DE  # noqa: E402
real_left, dl_at = DE.minutes_left, [None]
DE.minutes_left = lambda cfg, now: (T0 + dt.timedelta(minutes=dl_at[0]) - now).total_seconds() / 60 if dl_at[0] is not None else None
try:
    for what, states in (("games on", [(D, [game("live")])]), ("waiting for a puck drop", [(D, [game("pre", 500)])])):
        for at_min, want in ((200, 1), (30, 1), (-5, 0), (600, 0), (None, 0)):
            dl_at[0] = at_min
            calls, lines, el = run(states, budget=5 * 3600)
            r = [c[1] / 60 for c in calls if c[0] == "refresh-data.yml" and (at_min or 0) > c[1] / 60]
            ok(len(r) == want and all(30 <= at_min - x <= 40 for x in r), f"trade deadline in {at_min} minutes, {what}: {want} refresh before it ({r})")
finally:
    DE.minutes_left = real_left

# 11. plan(): poll while live, wait before a puck drop, done when the next game is far off.
real_npd = SB.next_puck_drop
try:
    SB.next_puck_drop = lambda sc, now: None
    ok(SB.plan({"live": {"games": [game("live")]}}, T0) == ("poll", 0), "plan: poll while a game is on")
    ok(SB.plan({"live": {"games": [game("final")]}}, T0) == ("done", 0), "plan: done with nothing left")
    SB.next_puck_drop = lambda sc, now: now + dt.timedelta(hours=2)
    w = SB.plan({"live": {"games": []}}, T0)
    ok(w[0] == "wait" and abs(w[1] - (7200 - 240)) < 1, f"plan: wait until four minutes before puck drop ({w})")
    SB.next_puck_drop = lambda sc, now: now + dt.timedelta(hours=12)
    ok(SB.plan({"live": {"games": []}}, T0) == ("done", 0), "plan: done when the next game is beyond the horizon")
finally:
    SB.next_puck_drop = real_npd

# Starting goalies (starting_goalies() in tools/scoreboard.py + tools/research/starting_goalies.py), offline: the page
# is read at most every 30 minutes, only while a game is still to start, a started game's listing is frozen, and a new
# entry is added only when the name or the strength changes.
sys.path.insert(0, os.path.join(ROOT, "tools", "research"))
import starting_goalies as SG  # noqa: E402

players = [{"pos": "G", "n": "Connor Hellebuyck", "nhl": 8476945, "t": "WPG", "nt": "NJD"},
           {"pos": "G", "n": "Jeremy Swayman", "nhl": 8480280, "t": "BOS", "nt": "BOS"},
           {"pos": "G", "n": "Samuel Montembeault", "nhl": 8478470, "t": "MTL", "nt": "DET"},
           {"pos": "F", "n": "Connor McDavid", "nhl": 8478402, "t": "EDM", "nt": "EDM"}]
page = [{"awayTeamAbbreviation": "NJ", "homeTeamAbbreviation": "BOS", "awayGoalieName": "Connor Hellebuyck",
         "homeGoalieName": "Jeremy Swayman", "awayNewsStrengthName": "Confirmed", "homeNewsStrengthName": None},
        {"awayTeamAbbreviation": "DET", "homeTeamAbbreviation": "EDM", "awayGoalieName": "Sam Montembeault",
         "homeGoalieName": "Stuart Skinner", "awayNewsStrengthName": "Likely", "homeNewsStrengthName": "Unconfirmed"}]
lst = SG.parse(page, SG.goalie_index(players))
ok(lst.get("NJD") == ["Connor Hellebuyck", "C", 8476945], f"starting goalies: team code fixed, confirmed, id by name ({lst.get('NJD')})")
ok(lst.get("BOS") == ["Jeremy Swayman", "", 8480280], "starting goalies: no strength yet = ''")
ok(lst.get("DET") == ["Sam Montembeault", "L", 8478470], f"starting goalies: id by team + last name when the first name differs ({lst.get('DET')})")
ok(lst.get("EDM") == ["Stuart Skinner", "", None], "starting goalies: a goalie not in the player list has no id; 'Unconfirmed' = ''")
h = SG.merge({}, lst, "2026-12-12T16:00Z")
h2 = SG.merge(h, lst, "2026-12-12T16:30Z")
ok(h2 == h, "starting goalies: no new entry when nothing changed")
h3 = SG.merge(h2, dict(lst, BOS=["Jeremy Swayman", "C", 8480280]), "2026-12-12T17:00Z")
ok(len(h3["BOS"]) == 2 and h3["BOS"][-1][0] == "2026-12-12T17:00Z" and len(h3["NJD"]) == 1, "starting goalies: a strength change adds an entry")
ok(len(h["BOS"]) == 1, "starting goalies: merge doesn't change the history it was given")

reads = []
real_listings = SG.listings
try:
    SG.listings = lambda day, pl=None, log=print: reads.append(day) or {"NJD": ["Connor Hellebuyck", "C", 8476945], "EDM": ["Stuart Skinner", "L", None]}
    cache = {"players": players}
    live = {"date": "2026-12-12", "games": [{"a": "NJD", "h": "BOS", "st": "pre"}, {"a": "DET", "h": "EDM", "st": "pre"}]}
    out = SB.starting_goalies(live, T0, cache, log=lambda m: None)
    ok(len(reads) == 1 and out and out["NJD"][-1][1:] == ["Connor Hellebuyck", "C", 8476945], f"live job: reads the page and keeps the listing ({out})")
    SB.starting_goalies(live, T0 + dt.timedelta(minutes=10), cache, log=lambda m: None)
    ok(len(reads) == 1, "live job: not read again within 30 minutes")
    live2 = {"date": "2026-12-12", "games": [{"a": "NJD", "h": "BOS", "st": "live"}, {"a": "DET", "h": "EDM", "st": "pre"}]}
    SG.listings = lambda day, pl=None, log=print: reads.append(day) or {"NJD": ["Jake Allen", "C", 8474596], "EDM": ["Stuart Skinner", "C", None]}
    out = SB.starting_goalies(live2, T0 + dt.timedelta(minutes=31), cache, log=lambda m: None)
    ok(len(reads) == 2 and out["NJD"][-1][1] == "Connor Hellebuyck" and out["EDM"][-1][2] == "C", f"live job: a started game's listing is frozen, the others update ({out})")
    live3 = {"date": "2026-12-12", "games": [{"a": "NJD", "h": "BOS", "st": "final"}, {"a": "DET", "h": "EDM", "st": "live"}]}
    SB.starting_goalies(live3, T0 + dt.timedelta(hours=3), cache, log=lambda m: None)
    ok(len(reads) == 2, "live job: no reads once every game has started")
    out = SB.starting_goalies({"date": "2026-12-13", "games": [{"a": "NJD", "h": "BOS", "st": "pre"}]}, T0 + dt.timedelta(hours=20), cache, log=lambda m: None)
    ok(len(reads) == 3 and out["EDM"][-1][2] == "C" and len(out) == 2 and all(len(v) == 1 for v in out.values()), "live job: a new day starts a new history")
    ok(SB.starting_goalies(live, T0, None) is None and len(reads) == 3, "one-off passes (no cache) don't read the page")
    SG.listings = lambda day, pl=None, log=print: None
    c2 = {"players": players, "sg": {"date": "2026-12-12", "hist": {"BOS": [["t", "Jeremy Swayman", "", 8480280]]}, "at": None}}
    out = SB.starting_goalies(live, T0, c2, log=lambda m: None)
    ok(out == {"BOS": [["t", "Jeremy Swayman", "", 8480280]]}, "live job: a failed read keeps the history it had")
finally:
    SG.listings = real_listings

# tonight's per-player lines in the game-log format (live["gl"]), from a made-up game: no network
real_fresh, real_gc, real_text = SB._fresh, SB.PC.game_cor, SB.PC._text
try:
    box = {"gameState": "LIVE", "awayTeam": {"id": 1}, "homeTeam": {"id": 6}, "playerByGameStats": {
        "awayTeam": {"forwards": [{"playerId": 11, "toi": "12:30", "goals": 1, "assists": 0, "pim": 2, "sog": 3, "hits": 1, "blockedShots": 0, "takeaways": 1},
                                  {"playerId": 12, "toi": "00:00", "goals": 0}],
                     "defense": [{"playerId": 13, "toi": "20:00", "goals": 0, "assists": 1, "pim": 0, "sog": 1, "hits": 4, "blockedShots": 2, "takeaways": 0}],
                     "goalies": [{"playerId": 19, "toi": "40:00", "goalsAgainst": 2, "shotsAgainst": 25, "starter": True}]},
        "homeTeam": {"forwards": [{"playerId": 21, "toi": "15:00", "goals": 1, "assists": 1, "pim": 0, "sog": 2, "hits": 0, "blockedShots": 1, "takeaways": 2}],
                     "defense": [], "goalies": [{"playerId": 29, "toi": "40:00", "goalsAgainst": 1, "shotsAgainst": 20, "starter": True},
                                                {"playerId": 28, "toi": "00:00"}]}}}
    pbp = {"awayTeam": {"id": 1}, "homeTeam": {"id": 6}, "rosterSpots": [1], "plays": [
        {"typeDescKey": "goal", "situationCode": "1451", "periodDescriptor": {"periodType": "REG"},
         "details": {"eventOwnerTeamId": 6, "scoringPlayerId": 21}}]}
    feeds = {"score": {"games": [{"id": 5, "gameType": 2, "gameState": "LIVE", "awayTeam": {"abbrev": "NJD", "score": 1},
                                  "homeTeam": {"abbrev": "BOS", "score": 2}, "periodDescriptor": {"number": 2}, "clock": {"secondsRemaining": 600}}]},
             "box": box, "play": pbp, "shif": {"data": []}}
    SB._fresh = lambda url, key: (feeds["shif"] if "shiftcharts" in url else feeds["box"] if url.endswith("/boxscore") else
                                  feeds["play"] if url.endswith("/play-by-play") else feeds["score"] if "/score/" in url else None)
    SB.PC._text = lambda *a, **k: "<html></html>"
    SB.PC.game_cor = lambda gid, pbp, rows, html, regular=True: ("html", {11: 3, 13: -2, 21: 1})
    lv = SB.live_day(dt.date(2026, 12, 12), None, T0)
    gl = lv.get("gl") or {}
    ok(set(gl) == {"11", "13", "19", "21", "29"}, f"live lines: everyone who has played, keyed by NHL id as text ({sorted(gl)})")
    ok(gl.get("11") == ["NJD", "BOS", 0, 1, 0, 2, 3, 0, 1, 0, 1, 3], f"live lines: a road skater's row in the game-log order ({gl.get('11')})")
    ok(gl.get("21") == ["BOS", "NJD", 1, 1, 1, 0, 2, 1, 0, 1, 2, 1], f"live lines: a home skater, his power-play goal in STP ({gl.get('21')})")
    ok(gl.get("19") == ["NJD", "BOS", 0, 1, 0, 2, 25, 0, 40.0] and gl.get("29") == ["BOS", "NJD", 1, 1, 0, 1, 20, 0, 40.0],
       f"live lines: goalies [team, opp, home, started, w, ga, sa, sho, minutes] ({gl.get('19')}, {gl.get('29')})")
    ok(gl.get("13", [None] * 12)[11] == -2 and lv["cor"], "live lines: counted Cor on the row")
finally:
    SB._fresh, SB.PC.game_cor, SB.PC._text = real_fresh, real_gc, real_text

# ---- a goalie's week line carries his own SVx (saves - (shots - goals)) as a 7th field when it isn't 0, and the team
# total adds it, so his save % on the site is saves / shots like Fantrax's (U.gSv)
look = {"g1": ("A", 101, True, False), "g2": ("B", 102, True, False)}.get
gk = {101: {"gp": 2, "w": 1, "ga": 5, "sa": 60, "sho": 0, "toi": 120.0, "svs": 56},   # 1 goal wasn't a shot on goal
      102: {"gp": 1, "w": 1, "ga": 2, "sa": 30, "sho": 0, "toi": 60.0, "svs": 28}}
r, _ = SB.team_totals([("g1", "G"), ("g2", "G")], look, {}, gk, lambda h: 0)
ok(r["pl"]["A"] == [2, 1, 5, 60, 0, 120.0, 1] and r["pl"]["B"] == [1, 1, 2, 30, 0, 60.0], f"goalie lines carry SVx when it isn't 0: {r['pl']}")
ok(r["tot"]["SVx"] == 1 and r["tot"]["GA"] == 7 and r["tot"]["SA"] == 90, f"team total adds it: {r['tot']['SVx']}")

# ---- a week whose own locked lineups can't be read (Fantrax refusing without an API key): the scoreboard scores it with
# each team's last locked lineup from the snapshot, flagged "est" (the page says so; E.history never counts it); the
# saved weekly history (history()) doesn't use the estimate
real = (SB.period_lineups, SB.range_stats, SB.count_cor, SB.API.OFFLINE, SB.period_bench)
try:
    SB.API.OFFLINE = True
    ok([SB.all_reports(*x) for x in (({1: {"hit": 2, "toi": 9}, 2: {"hit": 0}}, {9: {"gp": 1}}), ({1: {"hit": 2, "toi": 9}}, {}), ({1: {"toi": 9}}, {9: {"gp": 1}}), ({}, {}))] == [True, False, False, False], "an NHL report that came back empty isn't a week without hits, or without goalies")
    SB.range_stats = lambda a, b, max_age_days=0.02: ({}, {101: {"gp": 1, "w": 1, "ga": 2, "sa": 30, "sho": 0, "toi": 60.0, "svs": 28}})
    SB.count_cor = lambda *a, **k: "pbp"
    weeks = [{"n": 12, "start": "2026-12-14", "end": "2026-12-20", "lock": "2026-12-14T14:00:00-05:00"},
             {"n": 13, "start": "2026-12-21", "end": "2026-12-27", "lock": "2026-12-21T14:00:00-05:00"}]
    snap = {"fetched": "2026-12-15T12:32:56+00:00", "current": {"period": 12, "active": {"AAA": ["g1"], "BBB": ["g9"]}}}
    look = {"g1": ("A", 101, True, False), "g9": ("B", 109, True, False)}.get
    when = dt.datetime(2026, 12, 23, 15, tzinfo=dt.timezone.utc)
    SB.period_lineups = lambda period, teams, snap=None: None
    sc = SB.scoreboard(weeks, look, [1, 0, 0, 0], {}, snap, now=when, log=lambda *a: None)
    ok(sc["week"] == 13 and sc.get("est") == {"period": 12, "fetched": "2026-12-15T12:32:56+00:00"} and set(sc["teams"]) == {"AAA", "BBB"}
       and sc["teams"]["AAA"]["tot"]["GA"] == 2, f"no lineups for the week: scored with the last locked ones, flagged est ({sc.get('est')})")
    cache = {}
    sc = SB.scoreboard(weeks, look, [1, 0, 0, 0], {}, snap, now=when, log=lambda *a: None, cache=cache)
    ok(sc.get("est") and "lineups" not in cache, "... and the live job doesn't keep the estimate (the real lineups are tried again next pass)")
    # an earlier run scored the week with its own lineups and Fantrax fails now: those lineups stay, no estimate
    TM = {"a": {"code": "AAA"}, "b": {"code": "BBB"}}
    pub = {"week": 13, "teams": {"AAA": {"active": ["*g9*"]}, "BBB": {"active": ["*g1*"]}}}
    kept = SB.kept_lineups(pub, TM)
    ok(kept == {"n": 13, "v": {"AAA": [("g9", None)], "BBB": [("g1", None)]}}, f"kept lineups: from the last published score.json ({kept})")
    ok(SB.kept_lineups(dict(pub, est={"period": 12}), TM) is None and SB.kept_lineups(dict(pub, teams={"AAA": pub["teams"]["AAA"]}), TM) is None
       and SB.kept_lineups(None, TM) is None and SB.kept_lineups({"week": 13, "teams": {}}, {}) is None, "kept lineups: never an estimate, a file missing a team, or none")
    cache = {"kept": kept}
    sc = SB.scoreboard(weeks, look, [1, 0, 0, 0], TM, snap, now=when, log=lambda *a: None, cache=cache)
    ok("est" not in sc and sc["teams"]["BBB"]["tot"]["GA"] == 2 and sc["teams"]["AAA"]["tot"]["GA"] == 0 and "lineups" not in cache,
       "Fantrax failing after a good run: the week's own lineups stay, and are asked for again next pass")
    sc = SB.scoreboard(weeks, look, [1, 0, 0, 0], TM, snap, now=when, log=lambda *a: None, cache={"kept": dict(kept, n=12)})
    ok(sc.get("est"), "kept lineups of another week aren't used")
    SB.period_lineups = lambda period, teams, snap=None: {"AAA": [("g1", "G")]} if period == 13 else None
    sc = SB.scoreboard(weeks, look, [1, 0, 0, 0], {}, snap, now=when, log=lambda *a: None)
    ok("est" not in sc and set(sc["teams"]) == {"AAA"}, "with the week's own lineups: no estimate")
    SB.period_lineups = lambda period, teams, snap=None: None
    sc = SB.scoreboard(weeks, look, [1, 0, 0, 0], {}, {"fetched": "x", "current": {"period": 13, "active": {"AAA": ["g1"]}}}, now=when, log=lambda *a: None)
    ok("est" not in sc and not sc["teams"], "a snapshot that isn't from an earlier week: no estimate")
    # an NHL report that comes back empty in the middle of a week: what this run read earlier stays; without that, it says what is missing
    SB.period_lineups = lambda period, teams, snap=None: {"AAA": [("g1", "G")]} if period == 13 else None
    skw, gkw = {555: {"gp": 1, "hit": 1, "toi": 9.0}}, {101: {"gp": 1, "w": 1, "ga": 2, "sa": 30, "sho": 0, "toi": 60.0, "svs": 28}}
    was_rs, was_cc = SB.range_stats, SB.count_cor
    try:
        SB.count_cor = lambda *a, **k: "model"
        wk13 = [w for w in weeks if w["n"] == 13]
        SB.range_stats = lambda *a, **k: (dict(skw), dict(gkw))
        at = dt.datetime.fromisoformat(wk13[0]["end"] + "T15:00:00+00:00")
        c = {}
        full = SB.scoreboard(weeks, look, [1, 0, 0, 0], {}, snap, now=at, log=lambda *a: None, cache=c)
        ok("gap" not in full and c["whole"]["v"] == (skw, gkw), "every report there: nothing missing, and the run keeps them")
        for part, words in ((({555: {"gp": 1, "hit": 0, "toi": 9.0}}, dict(gkw)), ["hits, blocks and takeaways"]), ((dict(skw), {}), ["goalie numbers"]), (({}, dict(gkw)), ["skater numbers"])):
            SB.range_stats = lambda *a, part=part, **k: part
            ok(SB.scoreboard(weeks, look, [1, 0, 0, 0], {}, snap, now=at, log=lambda *a: None, cache=dict(c))["teams"] == full["teams"], f"an empty report mid-week: the numbers read before stay ({words})")
            j = SB.scoreboard(weeks, look, [1, 0, 0, 0], {}, snap, now=at, log=lambda *a: None)
            ok(j.get("gap") == words and j["final"] is False, f"... and a run that never had them says so ({j.get('gap')})")
    finally:
        SB.range_stats, SB.count_cor = was_rs, was_cc
    import tempfile
    with tempfile.TemporaryDirectory() as tmp:
        SB.period_bench = lambda *a, **k: None
        SB.API.OFFLINE = False
        hist = SB.history(weeks, look, [1, 0, 0, 0], {}, snap, raw_dir=tmp, now=dt.datetime(2026, 12, 30, 15, tzinfo=dt.timezone.utc), log=lambda *a: None)
        ok(not any(h["n"] == 13 for h in hist) and not os.path.exists(os.path.join(tmp, "week_13.json")), "the saved weekly history never uses the estimate")
    # a finished week counted the morning after (provisional) whose 3-day re-count can't read Fantrax: it re-counts from the
    # locked lineups its own record kept (fourth HQ usability test: Week 11 still "provisional" five days on)
    with tempfile.TemporaryDirectory() as tmp:
        look2 = {"g1": ("*g1*", 101, True, False)}.get
        SB.range_stats = lambda a, b, max_age_days=0.02: ({555: {"gp": 1, "hit": 1, "toi": 9.0}}, {101: {"gp": 1, "w": 1, "ga": 2, "sa": 30, "sho": 0, "toi": 60.0, "svs": 28}})
        with open(os.path.join(tmp, "week_12.json"), "w") as f:
            json.dump({"n": 12, "from": "2026-12-14", "to": "2026-12-20", "final": False, "cor": "pbp", "svx": True,
                       "teams": {"AAA": {"active": ["*g1*"], "tot": {"GA": 9}, "pl": {}, "bench": {}, "minors": {}}}}, f)
        h2 = SB.history(weeks, look2, [1, 0, 0, 0], {}, None, raw_dir=tmp, now=dt.datetime(2026, 12, 22, 15, tzinfo=dt.timezone.utc), log=lambda *a: None)
        ok([x["final"] for x in h2 if x["n"] == 12] == [False] and h2[0]["teams"]["AAA"]["GA"] == 9, "inside 3 days: no stored-lineup re-count yet")
        h2 = SB.history(weeks, look2, [1, 0, 0, 0], {}, None, raw_dir=tmp, now=dt.datetime(2026, 12, 24, 15, tzinfo=dt.timezone.utc), log=lambda *a: None)
        with open(os.path.join(tmp, "week_12.json")) as f:
            r12 = json.load(f)
        ok([x["final"] for x in h2 if x["n"] == 12] == [True] and h2[0]["teams"]["AAA"]["GA"] == 2 and r12.get("lineups") == "stored"
           and r12["teams"]["AAA"]["active"] == ["*g1*"], f"3 days on, no Fantrax: re-counted from the record's own lineups and final ({r12.get('lineups')}, GA {h2[0]['teams']['AAA'].get('GA')})")
        ok(SB.stored_lineups(tmp, 12) == {"AAA": [("g1", None)]} and SB.stored_lineups(tmp, 13) is None, "stored_lineups: the record's ids as Fantrax ids; none without a record")
finally:
    SB.period_lineups, SB.range_stats, SB.count_cor, SB.API.OFFLINE, SB.period_bench = real

# 13. fx.json: fresh Fantrax rosters for the site, read by this job (it holds the key; a page can't)
import tempfile  # noqa: E402
import fantrax_api as FX  # noqa: E402
SNAP = {"periods": [{"n": 12, "start": "2026-12-14T14:00:00.0-0500"}, {"n": 13, "start": "2026-12-21T14:00:00.0-0500"},
                    {"n": 14, "start": "2026-12-28T14:00:00.0-0500"}]}
ok(SB.fx_period(SNAP, dt.datetime(2026, 12, 18, 12, tzinfo=dt.timezone.utc)) == 13, "fx period: the next lock (13) mid-week 12")
ok(SB.fx_period(SNAP, dt.datetime(2026, 12, 21, 19, 1, tzinfo=dt.timezone.utc)) == 14, "fx period: just after week 13 locks, the next is 14")
ok(SB.fx_period(SNAP, dt.datetime(2027, 3, 1, tzinfo=dt.timezone.utc)) == 14 and SB.fx_period({}, dt.datetime(2027, 3, 1, tzinfo=dt.timezone.utc)) is None,
   "fx period: past the last lock, the last period; no periods, none")


def league(n_per=50, extra=None):
    ros = {f"t{i}": {"teamName": f"Team {i}", "salaryCap": 104000000, "rosterItems": [
        {"id": f"p{i}_{k}", "position": "F", "status": "ACTIVE" if k < 20 else "RESERVE", "salary": 1000000.0, "contract": {"name": "BID", "x": 1},
         "secret": "dropped"} for k in range(n_per)]} for i in range(14)}
    if extra:
        ros["t0"]["rosterItems"].append(extra)
    return {"period": 13, "rosters": ros}


STAND = [{"teamId": f"t{i}", "teamName": f"Team {i}", "rank": i + 1, "points": "100-80-5", "gamesBack": 0, "winPercentage": 0.55, "extra": 1} for i in range(14)]
asked = []
# 2027 round 1 whole with one traded pick, round 2 with a pick missing
PICKS = {"futureDraftPicks": [{"year": 2027, "round": r, "originalOwnerTeamId": f"t{i}", "currentOwnerTeamId": "t5" if (r, i) == (1, 3) else f"t{i}"}
                              for r in (1, 2) for i in range(14) if (r, i) != (2, 9)]}


def fake(ep, lg=None):
    asked.append(ep)
    if ep.startswith("getTeamRosters"):
        return lg or league()
    if ep.startswith("getStandings"):
        return STAND
    if ep.startswith("getDraftPicks"):
        return PICKS
    raise AssertionError(ep)


o = SB.fx_overlay(13, fake)
it = o["rosters"]["t0"]["rosterItems"][0]
ok(o["period"] == 13 and len(o["rosters"]) == 14 and sum(len(t["rosterItems"]) for t in o["rosters"].values()) == 700, "fx overlay: every team and player")
ok(set(it) == {"id", "position", "status", "salary", "contract"} and it["contract"] == {"name": "BID"} and o["rosters"]["t0"]["salaryCap"] == 104000000,
   "fx overlay: only the fields the site reads (no extras)")
ok(set(o["standings"][0]) == {"teamId", "teamName", "rank", "points", "gamesBack", "winPercentage"}, "fx overlay: standings trimmed too")
ok(any("period=13" in e for e in asked), f"fx overlay: rosters asked for the next lock's period ({asked})")
ok(SB.fx_overlay(13, lambda ep: league(n_per=5) if ep.startswith("getTeamRosters") else STAND) is None, "fx overlay: less than a whole league -> nothing")
ok(SB.fx_overlay(13, lambda ep: league() if ep.startswith("getTeamRosters") else (_ for _ in ()).throw(OSError("x")))["standings"] is None,
   "fx overlay: standings failing still gives the rosters")

ok(o["picks"] == {"rounds": ["2027-1"], "moved": [[2027, 1, "t3", "t5"]]}, f"fx overlay: the traded pick, and only rounds that came whole ({o['picks']})")
ok("picks" not in SB.fx_overlay(13, lambda ep: league() if ep.startswith("getTeamRosters") else STAND) and
   "picks" not in SB.fx_overlay(13, lambda ep: {"futureDraftPicks": []} if ep.startswith("getDraftPicks") else fake(ep)), "fx overlay: no picks, or an odd answer: none, and the rosters are still there")

# a team missing from the answer (9 of 14 teams is still 450 players): not a whole league either
TEAMS = {f"t{i}": {"code": f"C{i}"} for i in range(14)}


def nine():
    d = league()
    d["rosters"] = dict(list(d["rosters"].items())[:9])
    return d


ok(SB.fx_overlay(13, lambda ep: nine() if ep.startswith("getTeamRosters") else STAND, TEAMS) is None and SB.fx_overlay(13, fake, TEAMS),
   "fx overlay: a missing team -> nothing; all 14 -> the league")

real_key, real_off = FX.API_KEY, SB.API.OFFLINE
SB.API.OFFLINE = False
real_f = FX._fetch
try:
    FX._fetch = lambda ep: nine()
    s13 = {"current": {"period": 13, "active": {"C0": ["a"]}}}
    ok(SB.period_lineups(13, TEAMS) is None and SB.period_lineups(13, TEAMS, s13) == {"C0": [("a", None)]},
       "lineups: 9 of 14 teams is no answer (the snapshot's lineups for that week, or none)")
    FX._fetch = lambda ep: league()
    lu = SB.period_lineups(13, TEAMS)
    ok(lu and len(lu) == 14 and lu["C0"][0] == ("p0_0", "F") and all(len(v) == 20 for v in lu.values()), "lineups: all 14 teams are used, with their slots")
    FX._fetch = lambda ep: dict(league(), period=12)
    ok(SB.period_lineups(13, TEAMS) is None and SB.period_bench(13, TEAMS) is None and SB.period_lineups(12, TEAMS), "lineups: another period's answer is not used")
    FX._fetch = lambda ep: {k: v for k, v in league().items() if k != "period"}
    ok(SB.period_lineups(13, TEAMS), "lineups: an answer that names no period is used")
finally:
    FX._fetch = real_f
ok(SB.fx_overlay(14, fake, TEAMS) is None, "fx overlay: another period's rosters -> nothing")
NOW = dt.datetime(2026, 12, 18, 12, tzinfo=dt.timezone.utc)
with tempfile.TemporaryDirectory() as tmp:
    path = os.path.join(tmp, "fx.json")
    try:
        FX.API_KEY = ""
        ok(SB.fx_refresh(path, SNAP, NOW, fetch=fake) is False and not os.path.exists(path), "fx refresh: no key, no file (and no request)")
        FX.API_KEY = "k"
        ok(SB.fx_refresh(path, SNAP, NOW, fetch=fake) is True and os.path.exists(path), "fx refresh: with a key, the file is written")
        import json as _j
        with open(path) as f:
            first = _j.load(f)
        ok(first["at"] == "2026-12-18T12:00:00Z" and first["period"] == 13, f"fx refresh: stamped with the read time ({first.get('at')})")
        ok(SB.fx_refresh(path, SNAP, NOW + dt.timedelta(minutes=15), fetch=fake) is False, "fx refresh: nothing changed -> not rewritten")
        with open(path) as f:
            ok(_j.load(f)["at"] == first["at"], "... and the old stamp stays")
        moved = {"id": "new1", "position": "D", "status": "RESERVE", "salary": 750000, "contract": {"name": "FA"}}
        ok(SB.fx_refresh(path, SNAP, NOW + dt.timedelta(minutes=30), fetch=lambda ep: fake(ep, league(extra=moved))) is True, "fx refresh: an add -> rewritten")
        lines = []
        ok(SB.fx_refresh(path, SNAP, NOW, fetch=lambda ep: (_ for _ in ()).throw(FX.FantraxRefused("bad key")), log=lines.append) is False and os.path.exists(path)
           and any("failed" in x for x in lines), "fx refresh: a refused read leaves the last file")
        ok(SB.fx_refresh(path, SNAP, NOW, fetch=lambda ep: league(n_per=3) if ep.startswith("getTeamRosters") else STAND, log=lines.append) is False,
           "fx refresh: half a league leaves the last file")
        with open(path) as f:
            ok(any(i["id"] == "new1" for i in _j.load(f)["rosters"]["t0"]["rosterItems"]), "... which still has the add")
        # only the standings call fails: the last standings stay, with the time they were read
        def no_st(lg=None):
            return lambda ep: fake(ep, lg) if ep.startswith("getTeamRosters") else (_ for _ in ()).throw(OSError("x"))
        read = lambda: _j.load(open(path))
        at0 = read()["at"]
        ok(SB.fx_refresh(path, SNAP, NOW + dt.timedelta(minutes=45), fetch=no_st(league(extra=moved))) is False, "fx refresh: standings failed, rosters the same -> not rewritten")
        ok(SB.fx_refresh(path, SNAP, NOW + dt.timedelta(minutes=60), fetch=no_st()) is True and len(read()["standings"]) == 14 and read()["standingsAt"] == at0
           and read()["at"] == "2026-12-18T13:00:00Z", "fx refresh: standings failed -> the last ones, with their own time")
        ok(SB.fx_refresh(path, SNAP, NOW + dt.timedelta(minutes=75), fetch=no_st(league(extra=moved))) is True and read()["standingsAt"] == at0, "... and that time stays through a second failure")
        os.remove(path)   # a failed publish removes the file
        ok(SB.fx_refresh(path, SNAP, NOW + dt.timedelta(minutes=90), fetch=no_st()) is True and read()["standingsAt"] == at0 and read()["standings"], "... and when the file was removed in between")
        won = [dict(x, points="101-80-5") for x in STAND]
        ok(SB.fx_refresh(path, SNAP, NOW + dt.timedelta(minutes=105), fetch=lambda ep: won if ep.startswith("getStandings") else league()) is True
           and "standingsAt" not in read() and read()["standings"][0]["points"] == "101-80-5", "fx refresh: standings read again -> the new ones")
    finally:
        FX.API_KEY, SB.API.OFFLINE = real_key, real_off

# 14. The night loop publishes when fx.json changes, even when the scores didn't, at most every 15 minutes
with tempfile.TemporaryDirectory() as tmp:
    out, log_pub = os.path.join(tmp, "score.json"), os.path.join(tmp, "published.txt")
    clock, refreshed = Clock(), []
    real = (SB._published, SB.scoreboard, SB.redispatch, SB.now_utc, SB.next_puck_drop, SB.fx_refresh, time.time, time.sleep)

    def fake_refresh(path, snap, now, fetch=None, log=print):
        refreshed.append(clock.t - 1_000_000.0)
        with open(path, "w") as f:
            f.write(str(len(refreshed)))
        return len(refreshed) in (1, 3)   # changed on the 1st and 3rd read

    SB._published = lambda: ({"weeks": [], "corModel": [1]}, {}, SNAP)
    SB.scoreboard = lambda *a, **k: {"week": 12, "teams": {}, "live": {"date": D, "games": [game("live")]}}   # never changes after the first pass
    SB.redispatch = lambda log=print, wf=None: True
    SB.now_utc, SB.next_puck_drop, SB.fx_refresh = clock.now, lambda sc, now: None, fake_refresh
    time.time, time.sleep = clock.time, clock.sleep
    try:
        SB.session(out, f"echo x >> {log_pub}", every=180, budget=3600, horizon=9 * 3600, log=lambda m: None)
    finally:
        SB._published, SB.scoreboard, SB.redispatch, SB.now_utc, SB.next_puck_drop, SB.fx_refresh, time.time, time.sleep = real
    pubs = open(log_pub).read().count("x") if os.path.exists(log_pub) else 0
    ok(refreshed[:4] == [0, 900, 1800, 2700], f"fx refresh every 15 minutes, not every pass ({refreshed[:6]})")
    ok(pubs == 2, f"published twice: the first pass (scores + rosters) and the 3rd roster read; not on unchanged passes ({pubs})")

# 15. A failed publish when only the rosters changed removes only fx.json: score.json stays, so a following pass that
# can't score still publishes it (with the old code it went missing from live-data until the next scored change)
with tempfile.TemporaryDirectory() as tmp:
    out, log_pub, cnt = os.path.join(tmp, "score.json"), os.path.join(tmp, "published.txt"), os.path.join(tmp, "n")
    clock, reads = Clock(), [0]
    real = (SB._published, SB.scoreboard, SB.redispatch, SB.now_utc, SB.next_puck_drop, SB.fx_refresh, time.time, time.sleep)

    def fake_refresh(path, snap, now, fetch=None, log=print):
        reads[0] += 1
        changed = not os.path.exists(path) or reads[0] == 3
        with open(path, "w") as f:
            f.write(str(reads[0]))
        return changed

    def board(*a, **k):
        if clock.t - 1_000_000.0 == 1980:   # the pass right after the failed publish can't score
            raise RuntimeError("NHL feed down")
        return {"week": 12, "teams": {}, "live": {"date": D, "games": [game("live")]}}

    SB._published = lambda: ({"weeks": [], "corModel": [1]}, {}, SNAP)
    SB.scoreboard, SB.redispatch = board, (lambda log=print, wf=None: True)
    SB.now_utc, SB.next_puck_drop, SB.fx_refresh = clock.now, lambda sc, now: None, fake_refresh
    time.time, time.sleep = clock.time, clock.sleep
    pub = (f"n=$(cat {cnt} 2>/dev/null || echo 0); n=$((n+1)); echo $n > {cnt}; "
           f"if [ -f {out} ]; then echo $n:score >> {log_pub}; else echo $n:noscore >> {log_pub}; fi; [ $n -ne 2 ]")
    try:
        SB.session(out, pub, every=180, budget=2400, horizon=9 * 3600, log=lambda m: None)
    finally:
        SB._published, SB.scoreboard, SB.redispatch, SB.now_utc, SB.next_puck_drop, SB.fx_refresh, time.time, time.sleep = real
    got = open(log_pub).read().split() if os.path.exists(log_pub) else []
    ok(got[:3] == ["1:score", "2:score", "3:score"], f"after a failed rosters-only publish, the next one still carries score.json ({got})")

# 19. The World Juniors' scores of the day (wjc.json): a program of its own, and whatever it does the scoreboard's evening is the same
import subprocess  # noqa: E402

real_wjc, real_file, real_wait, real_offline = SB.wjc_refresh, SB.WJC, SB.WJC_WAIT, SB.API.OFFLINE
STORY = """import json, sys
path, now = sys.argv[1:]
t = now[11:16]
if "03:20" <= t < "03:40": json.dump({"games": 1}, open(path, "w"))
if t >= "03:40": json.dump({"games": 2}, open(path, "w"))"""   # (stands in for wjc_results.py --live: a score at 10:20 PM and one at 10:40)
FAULTS = {"nothing new": "", "raises": "raise ValueError('a story in another form')", "ends the program": "import os; os._exit(9)", "hangs": "import time; time.sleep(60)",
          "says a lot": "import sys; sys.stderr.write('x' * 300000); sys.exit(3)"}


def night(code=None, wjc=None, pushes=None, waits=None, old=True):
    """An evening of the live job from 10 PM Eastern on (a goal in an NHL game every 10 minutes for an hour, then nothing):
    what was published each time, when each pass was, the log, the seconds it really took."""
    with tempfile.TemporaryDirectory() as tmp:
        out, log_pub, clock, passes, lines, asked = os.path.join(tmp, "score.json"), os.path.join(tmp, "published.txt"), Clock(), [], [], []
        if old:
            json.dump({"week": 12, "teams": {}, "live": None}, open(out, "w"))
        SB.WJC = os.path.join(tmp, "wjc_file.json")
        if wjc is not None:
            open(SB.WJC, "w").write(wjc)
        real = (SB._published, SB.scoreboard, SB.redispatch, SB.now_utc, SB.next_puck_drop, SB.fx_refresh, time.time, time.sleep)

        def board(*a, **k):
            m = int((clock.t - 1_000_000.0) // 60)
            passes.append(clock.t - 1_000_000.0)
            if waits:
                return {"week": 12, "teams": {}, "live": {"date": D, "games": [game("pre", waits)]}}
            return {"week": 12, "teams": {}, "live": {"date": D, "games": [dict(game("live"), g=min(m // 10, 6))]}}
        SB._published, SB.scoreboard, SB.redispatch = (lambda: ({"weeks": [], "corModel": [1]}, {}, {})), board, (lambda log=print, wf=None: True)
        SB.fx_refresh, SB.now_utc, SB.next_puck_drop = (lambda *a, **k: False), clock.now, (lambda sc, now: T0 + dt.timedelta(minutes=waits) if waits else None)
        SB.wjc_refresh = lambda path, now, log=print: asked.append(clock.t - 1_000_000.0) or real_wjc(path, now, log=log, cmd=[sys.executable, "-c", code or "", path, now.isoformat()])
        t, nap = time.time, time.sleep
        t1 = t()
        time.time, time.sleep = clock.time, lambda s: clock.sleep(s) if s >= 1 else nap(s)   # (subprocess waits for its program in small real naps)
        try:
            SB.session(out, f"k=$(grep -c . {log_pub} 2>/dev/null); echo \"$(cat {out} 2>/dev/null | tr -d ' ' | grep -o '.g.:[0-9]*' || echo none)/$(cat {tmp}/wjc.json 2>/dev/null)\" >> {log_pub}; {pushes or 'true'}", every=180, budget=5400, horizon=9 * 3600, log=lines.append)
        finally:
            SB._published, SB.scoreboard, SB.redispatch, SB.now_utc, SB.next_puck_drop, SB.fx_refresh, time.time, time.sleep = real
        return [x for x in (open(log_pub).read().split("\n") if os.path.exists(log_pub) else []) if x], passes, lines, t() - t1, asked


ON, OFF = json.dumps({"start": "2026-12-10", "end": "2026-12-20"}), json.dumps({"start": "2026-12-26", "end": "2027-01-05"})
SB.API.OFFLINE, SB.WJC_WAIT = False, 5
try:
    P0, T_0, L_0, _, _ = night("", OFF)
    ok(len(P0) == 7 and not any("World Juniors" in x for x in L_0) and all(x.endswith("/") for x in P0), f"World Juniors: outside the tournament the evening is as it was ({P0})")
    P, T, L, _, asked = night(STORY, ON)
    ok(T == T_0 and [x.split("/")[0] for i, x in enumerate(P) if not i or x.split("/")[0] != P[i - 1].split("/")[0]] == [x[:-1] for x in P0], f"World Juniors: the scoreboard's passes and what it publishes stay the same ({P})")
    first, second = [next(i for i, x in enumerate(P) if f'"games": {k}' in x) for k in (1, 2)]
    ok(len(P) == 9 and P[first].split("/")[0] == P[first - 1].split("/")[0] and P[second].split("/")[0] == P[second - 1].split("/")[0] and '"games": 2' in P[-1], f"World Juniors: each new score is published once, by itself, on top of the live scores ({P})")
    ok(asked == [k * 900 for k in range(len(asked))] and len(asked) == 6, f"World Juniors: one reading every 15 minutes ({asked})")
    ok(sum("World Juniors scores -> published" in x for x in L) == 2, "World Juniors: the log says so")
    SB.WJC_WAIT = 0.6
    for what, code in FAULTS.items():
        P, T, L, took, asked = night(code, ON)
        said = [x for x in L if "World Juniors" in x]
        ok(P == P0 and T == T_0 and len(asked) == 6, f"World Juniors, {what}: the scoreboard's evening is the same ({P}, {len(asked)})")
        ok(len(said) == (0 if what == "nothing new" else 6) and all(len(x) < 300 and "\n" not in x for x in said), f"World Juniors, {what}: one short line in the log each time ({said[:1]})")
        ok(took < 6 * 0.6 + 5, f"World Juniors, {what}: a reading takes no longer than it may ({took:.1f} s)")
    ok("no answer in time" in " ".join(x for x in night(FAULTS["hangs"], ON)[2]), "World Juniors, hangs: the log says there was no answer")
    SB.WJC_WAIT = 5
    for what, f in (("no file", None), ("a broken file", '{"start": '), ("a file without dates", "{}"), ("a list", "[]"), ("a date that is a number", '{"start": 5, "end": 6}')):
        P, T, L, _, _ = night(STORY, f)
        ok(P == P0 and T == T_0 and not any("World Juniors" in x for x in L), f"World Juniors, {what} in the checkout: nothing happens ({P})")
    # publishing fails: the live scores come first, the World Juniors' are tried again with the next reading; never without the live scores
    P, T, L, _, _ = night(STORY, ON, pushes="[ ${k:-0} -ne 3 ]")
    ok(T == T_0 and '"games": 2' in P[-1] and not any(x.startswith("none") for x in P), f"World Juniors: a publish that failed ({P})")
    P, T, L, _, _ = night(STORY, ON, pushes="false")
    ok(T == T_0 and not any(x.startswith("none") for x in P) and '"games": 2' in P[-1], f"World Juniors: nothing can be published: never without the live scores ({P[-3:]})")
    P, T, L, _, _ = night(STORY, ON, old=False)
    ok(T == T_0 and P[0] == P0[0] and '"games": 2' in P[-1], f"World Juniors: the first run ever, no score.json from before ({P})")
    # the real program, an hour into the tournament's first game: it starts, finds nothing to ask for and ends well
    SB.WJC, first = real_file, sorted(json.load(open(real_file, encoding="utf-8"))["games"], key=lambda g: g["d"] + g["t"])[0]
    said = []
    ok(real_wjc(os.path.join(ROOT, "no-such-folder", "wjc.json"), dt.datetime.fromisoformat(f"{first['d']}T{first['t']}:00-05:00").astimezone(dt.timezone.utc) + dt.timedelta(hours=1), log=said.append) is False and not said,
       f"World Juniors: the program itself starts ({said})")
    # waiting for the night's first NHL game: a look every 15 minutes instead of every half hour, during the tournament only
    ok(night(STORY, ON, waits=300)[1][:4] == [0, 900, 1800, 2700] and night(STORY, OFF, waits=300)[1][:3] == [0, 1800, 3600], "World Juniors: while the job waits for the first puck drop")
    SB.API.OFFLINE = True
    ok(night(STORY, ON)[0] == P0, "World Juniors: nothing is asked offline")
finally:
    SB.wjc_refresh, SB.WJC, SB.WJC_WAIT, SB.API.OFFLINE = real_wjc, real_file, real_wait, real_offline

# 20. What goes out: tools/live_publish.sh with each set of files (git's push goes to a folder here)
with tempfile.TemporaryDirectory() as tmp:
    here, there = os.path.join(tmp, "job"), os.path.join(tmp, "remote.git")
    os.makedirs(here)
    subprocess.run(["git", "init", "-q", "--bare", there], check=True)
    conf = os.path.join(tmp, "gitconfig")
    open(conf, "w").write(f'[url "file://{there}"]\n\tinsteadOf = https://x-access-token:tok{"@"}github.com/o/r.git\n')
    env = dict(os.environ, GH_TOKEN="tok", GITHUB_REPOSITORY="o/r", GIT_CONFIG_GLOBAL=conf, GIT_CONFIG_NOSYSTEM="1")
    for k in ("GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"):
        env.pop(k, None)
    for files in (["score.json"], ["score.json", "fx.json"], ["score.json", "fx.json", "wjc.json"], ["score.json", "wjc.json"], ["wjc.json"], []):
        for f in ("score.json", "fx.json", "wjc.json"):
            if os.path.exists(os.path.join(here, f)):
                os.remove(os.path.join(here, f))
        for f in files:
            open(os.path.join(here, f), "w").write("{}")
        r = subprocess.run(["bash", os.path.join(ROOT, "tools", "live_publish.sh"), "score.json"], cwd=here, env=env, capture_output=True, text=True)
        got = subprocess.run(["git", "--git-dir", there, "ls-tree", "--name-only", "live-data"], capture_output=True, text=True, env=env).stdout.split()
        if "score.json" in files:
            ok(r.returncode == 0 and got == sorted(["README.md"] + files), f"publish: {files} ({got}, {r.stderr.strip()[-200:]})")
        else:
            ok(r.returncode != 0, f"publish: {files or 'nothing'}: refused, what is out stays")

print(f"check_live: {n - fails}/{n} ok")
sys.exit(1 if fails else 0)
