"""Checks for the live scoreboard's game-night loop (session() in tools/scoreboard.py): when it waits, when it stops,
and that it starts the site's data refresh once after the night's last game (not before, not twice, and not from a
run that saw no game in progress). Runs on a fake clock with made-up scoreboards, so no network. Exits non-zero on
failure.
    python tools/test/check_live.py
"""
import contextlib
import datetime as dt
import io
import json
import os
import shutil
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


PASSES, ENDS = [], []   # the fake time of each pass of the last run; what every run ended with (anything but 0 is a failed job on GitHub)


def run(states, env=None, budget=5.3 * 3600, every=180):
    """states: one entry per scoreboard pass, each (date, [game states]) or None for a failed pass; the last entry
    repeats. Returns (dispatched workflows with the fake time of each, log lines, fake seconds elapsed)."""
    clock, calls, lines, i = Clock(), [], [], [0]
    PASSES.clear()
    saved = {k: os.environ.get(k) for k in ("DP_REFRESH_WORKFLOW", "DP_REFRESH_SETTLE")}
    for k in saved:
        os.environ.pop(k, None)
    os.environ.update(env or {})

    def fake_scoreboard(*a, **k):
        st = states[min(i[0], len(states) - 1)]
        i[0] += 1
        PASSES.append(clock.t - 1_000_000.0)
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
        ENDS.append(SB.session(None, None, every=every, budget=budget, horizon=9 * 3600, log=lines.append))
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
            ok(len(PASSES) <= (104 if states[0][1][0]["st"] == "live" else 14), f"trade deadline in {at_min} minutes, {what}: no extra passes for it ({len(PASSES)})")
finally:
    DE.minutes_left = real_left

# 10c. An afternoon game is over and the evening's are still to come: the night isn't. The day after: one refresh, 20 minutes after
# the last game, and then long naps until the next puck drop, with a pass four minutes before it
calls, lines, el = run([(D, [game("live"), game("pre", 300)])] * 2 + [(D, [game("final"), game("pre", 300)])], budget=4 * 3600)
ok(not [c for c in calls if c[0] == "refresh-data.yml"], f"a matinee over, evening games to come: no refresh yet ({calls})")
calls, lines, el = run([(D, [game("live")])] * 2 + [("2026-12-11", [game("pre", 8 * 60)])])
r = [c[1] / 60 for c in calls if c[0] == "refresh-data.yml"]
ok(len(r) == 1 and 6 + 20 <= r[0] <= 6 + 21 and len(PASSES) < 20, f"the next game is hours away: the refresh 20 minutes after the last one, then half-hour naps ({r}, {len(PASSES)} passes)")
calls, lines, el = run([(D, [game("pre", 75)])], budget=80 * 60)
ok(PASSES[:4] == [0, 1800, 3600, 71 * 60], f"waiting for a puck drop: a look every half hour, and there four minutes before it ({PASSES[:4]})")

calls, lines, el = run([(D, [game("live")])] * 2 + [("2026-12-11", [game("pre", 8 * 60)])] * 4 + [("2026-12-11", [])])
ok(len([c for c in calls if c[0] == "refresh-data.yml"]) == 1 and el < 3 * 3600, f"refreshed while it waited, then nothing left to wait for: not a second refresh ({calls})")
calls, lines, el = run([(D, [game("live")])] * 2 + [None] * 15 + [(D, [game("live")])], budget=2 * 3600)
ok(not [c for c in calls if c[0] == "refresh-data.yml"], f"45 minutes of failed passes in the middle of a game: the night isn't over ({calls})")
ok(set(ENDS) == {0}, f"every run ends well ({ENDS})")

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
    SB.next_puck_drop = lambda sc, now: now + dt.timedelta(hours=9, minutes=4)
    ok(SB.plan(None, T0) == ("wait", 9 * 3600) == SB.plan({}, T0) == SB.plan({"live": {"games": None}}, T0), "plan: nine hours is within reach; a pass that failed has no games")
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
        look2 = {"g1": ("*g1*", 101, True, False), "s1": ("*s1*", 555, False, False)}.get
        SB.range_stats = lambda a, b, max_age_days=0.02: ({555: {"gp": 1, "g": 1, "a": 0, "pim": 0, "sog": 2, "stp": 0, "hit": 1, "blk": 0, "tk": 0, "toi": 9.0, "sat": 0, "pp": 0, "shtoi": 0}}, {101: {"gp": 1, "w": 1, "ga": 2, "sa": 30, "sho": 0, "toi": 60.0, "svs": 28}})
        with open(os.path.join(tmp, "week_12.json"), "w") as f:
            json.dump({"n": 12, "from": "2026-12-14", "to": "2026-12-20", "final": False, "cor": "pbp", "svx": True,
                       "teams": {"AAA": {"active": ["*g1*"], "tot": {"GA": 9}, "pl": {}, "bench": {"*s1*": [1, 0, 0, 0, 0, 0, 0, 0, 0, 0]}}}}, f)
        h2 = SB.history(weeks, look2, [1, 0, 0, 0], {}, None, raw_dir=tmp, now=dt.datetime(2026, 12, 22, 15, tzinfo=dt.timezone.utc), log=lambda *a: None)
        ok([x["final"] for x in h2 if x["n"] == 12] == [False] and h2[0]["teams"]["AAA"]["GA"] == 9, "inside 3 days: no stored-lineup re-count yet")
        h2 = SB.history(weeks, look2, [1, 0, 0, 0], {}, None, raw_dir=tmp, now=dt.datetime(2026, 12, 23, 15, tzinfo=dt.timezone.utc), log=lambda *a: None)
        with open(os.path.join(tmp, "week_12.json")) as f:
            r12 = json.load(f)
        ok([x["final"] for x in h2 if x["n"] == 12] == [True] and h2[0]["teams"]["AAA"]["GA"] == 2 and r12.get("lineups") == "stored"
           and r12["teams"]["AAA"]["active"] == ["*g1*"], f"3 days on, no Fantrax: re-counted from the record's own lineups and final ({r12.get('lineups')}, GA {h2[0]['teams']['AAA'].get('GA')})")
        ok(r12["teams"]["AAA"]["bench"] == {"*s1*": [1, 1, 0, 0, 2, 0, 1, 0, 0, 0.0]} and r12["teams"]["AAA"]["minors"] == {}, f"... its bench as well ({r12['teams']['AAA'].get('bench')})")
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
        ok(read()["picks"] == {"rounds": ["2027-1"], "moved": [[2027, 1, "t3", "t5"]]} and read()["picksAt"] == at0, "... and the picks the same way")
        ok(SB.fx_refresh(path, SNAP, NOW + dt.timedelta(minutes=75), fetch=no_st(league(extra=moved))) is True and read()["standingsAt"] == at0, "... and that time stays through a second failure")
        ok(read()["picksAt"] == at0, "... the picks' too")
        SB.FX_STAND.clear()   # another run of the job: only the file knows them
        ok(SB.fx_refresh(path, SNAP, NOW + dt.timedelta(minutes=80), fetch=no_st()) is True and read()["standingsAt"] == at0 and len(read()["standings"]) == 14, "... and through the next run of the job")
        os.remove(path)   # a failed publish removes the file
        ok(SB.fx_refresh(path, SNAP, NOW + dt.timedelta(minutes=90), fetch=no_st()) is True and read()["standingsAt"] == at0 and read()["standings"], "... and when the file was removed in between")
        won = [dict(x, points="101-80-5") for x in STAND]
        ok(SB.fx_refresh(path, SNAP, NOW + dt.timedelta(minutes=105), fetch=lambda ep: won if ep.startswith("getStandings") else league()) is True
           and "standingsAt" not in read() and read()["standings"][0]["points"] == "101-80-5", "fx refresh: standings read again -> the new ones")
        ok(SB.fx_refresh(path, dict(SNAP, teams=TEAMS), NOW, fetch=lambda ep: nine() if ep.startswith("getTeamRosters") else fake(ep), log=lines.append) is False, "fx refresh: teams of ours missing: the last file stays")
        os.remove(path); SB.FX_STAND.clear()
        ok(SB.fx_refresh(path, SNAP, NOW, fetch=no_st()) is True and read()["standings"] is None and "standingsAt" not in read() and "picks" not in read(), "fx refresh: standings and picks never read yet: the rosters go out without them")
        no = lambda ep: (_ for _ in ()).throw(AssertionError("Fantrax asked"))
        said, was = [], FX.LEAGUE_SERVER
        SB.API.OFFLINE = True
        r = [SB.fx_refresh(path, SNAP, NOW, fetch=no, log=said.append)]
        SB.API.OFFLINE, FX.LEAGUE_SERVER = False, "https://league.example.com"
        r.append(SB.fx_refresh(path, SNAP, NOW, fetch=no, log=said.append))
        FX.LEAGUE_SERVER = was
        r.append(SB.fx_refresh(path, dict(SNAP, source="league-server"), NOW, fetch=no, log=said.append))
        ok(r == [False] * 3 and not said, f"fx refresh: Fantrax isn't asked offline or for a league on its own server ({said})")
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

# 14b. ... and when the scores change, the rosters or not; a publish that failed is tried again on the next pass, changed or not
for fails_at, want in ((None, ["1", "2", "3"]), (2, ["1", "2", "2", "3"])):
    with tempfile.TemporaryDirectory() as tmp:
        out, log_pub = os.path.join(tmp, "score.json"), os.path.join(tmp, "published.txt")
        clock, goals = Clock(), [0]
        real = (SB._published, SB.scoreboard, SB.redispatch, SB.now_utc, SB.next_puck_drop, SB.fx_refresh, time.time, time.sleep)
        SB._published = lambda: ({"weeks": [], "corModel": [1]}, {}, SNAP)
        # a goal on the 1st, 3rd and 6th pass
        SB.scoreboard = lambda *a, **k: goals.__setitem__(0, goals[0] + 1) or {"week": 1 + (goals[0] > 2) + (goals[0] > 5), "teams": {}, "live": {"date": D, "games": [game("live")]}}
        SB.redispatch, SB.fx_refresh = (lambda log=print, wf=None: True), (lambda *a, **k: False)
        SB.now_utc, SB.next_puck_drop, time.time, time.sleep = clock.now, (lambda sc, now: None), clock.time, clock.sleep
        try:
            SB.session(out, f"sed 's/.*week.:\\([0-9]\\).*/\\1/' {out} >> {log_pub}; echo >> {log_pub}; [ $(grep -c . {log_pub}) -ne {fails_at or 0} ]", every=180, budget=1800, horizon=9 * 3600, log=lambda m: None)
        finally:
            SB._published, SB.scoreboard, SB.redispatch, SB.now_utc, SB.next_puck_drop, SB.fx_refresh, time.time, time.sleep = real
        ok(open(log_pub).read().split() == want, f"published on every change of the scores, again after a failure ({open(log_pub).read().split()})")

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

# 16. A week worked out by hand: three NHL days, a game in progress, two more days. The NHL's reports and feeds and Fantrax's
# rosters are stand-ins at the lowest level, so everything between them and the numbers on the site runs. The numbers wanted
# below were added up by hand from this table, not by the code they check.
DAYS = {   # {day: {NHL id: that day's line}}; skaters: goals, assists, PIM, shots, PP points, SH points, hits, blocks, takeaways, Cor, PP seconds, SH seconds
    "2026-12-14": {101: (1, 1, 2, 4, 1, 1, 2, 1, 3, 5, 120, 60), 102: (0, 2, 0, 1, None, None, None, None, None, -3, None, None), 104: (2, 0, 0, 5, 0, 0, 1, 0, 0, 2, 0, 0),
                   201: ("W", 2, 30, 28, 0, 3600)},   # goalies: W or L, goals against, shots, saves, shutouts, seconds
    "2026-12-15": {103: (1, 0, 4, 2, 0, 0, 3, 4, 1, 4, 0, 0), 105: (1, 2, 0, 3, 0, 0, 0, 0, 0, 1, 0, 0), 106: (0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0),
                   107: (5, 0, 0, 9, 0, 0, 0, 0, 0, 9, 0, 0), 202: ("W", 0, 25, 25, 1, 3600)},
    "2026-12-16": {101: (0, 1, 0, 1, 1, 0, 0, 2, 0, -1, 60, 0), 201: ("L", 3, 20, 18, 0, 3540)},   # (one of the 3 goals wasn't a shot on goal)
    "2026-12-17": {101: (1, 0, 0, 2, 1, 0, 1, 0, 1, 2, 60, 0), 104: (1, 0, 0, 3, 0, 1, 0, 0, 0, -4, 0, 60), 201: ("W", 1, 28, 27, 0, 3600), 202: ("L", 2, 9, 7, 0, 1200)},
    "2026-12-18": {102: (0, 1, 0, 3, 0, 0, 0, 0, 0, 6, 0, 0)},
    "2026-12-19": {}, "2026-12-20": {}}
for d in list(DAYS)[:5]:   # and two players nobody has
    DAYS[d].update({150: (3, 3, 3, 3, 0, 0, 3, 3, 3, 3, 0, 0), 250: ("L", 3, 30, 27, 0, 3600)})
WHO = {"f1": ("*f1*", 101, False, False), "d2": ("*d2*", 102, False, True), "d3": ("*d3*", 103, False, True), "w4": ("*w4*", 104, False, False), "f5": ("*f5*", 105, False, False),
       "m6": ("*m6*", 106, False, False), "i7": ("*i7*", 107, False, False), "g1": ("*g1*", 201, True, False), "g2": ("*g2*", 202, True, False), "n8": ("*n8*", None, False, False)}
SLOTS = {"t1": [("f1", "F", "ACTIVE"), ("d2", "D", "ACTIVE"), ("d3", "F", "ACTIVE"), ("g1", "G", "ACTIVE"), ("f5", "F", "RESERVE"), ("m6", "F", "MINORS"), ("i7", "F", "INJURED_RESERVE")],
         "t2": [("w4", "D", "ACTIVE"), ("g2", "G", "ACTIVE"), ("n8", "F", "ACTIVE"), ("x9", "F", "ACTIVE")]}   # n8: no NHL id; x9: not on file at all
WEEKS = [{"n": 11, "start": "2026-12-07", "end": "2026-12-13", "lock": "2026-12-07T14:00:00-05:00"}, {"n": 12, "start": "2026-12-14", "end": "2026-12-20", "lock": "2026-12-14T14:00:00-05:00"},
         {"n": 13, "start": "2026-12-21", "end": "2026-12-27", "lock": "2026-12-21T14:00:00-05:00"}, {"n": 14, "start": "2026-12-28", "end": "2027-01-03", "lock": None}]
T2, CORM = {"t1": {"code": "AAA"}, "t2": {"code": "BBB"}}, [0.1, 1, -2, 0.5]
utc = lambda *a: dt.datetime(*a, tzinfo=dt.timezone.utc)
quiet = lambda *a, **k: None


def nhl_report(kind, report, start, end, game_type=2, max_age_days=0.02):
    """The NHL's report over a range of days, added up over DAYS (what isn't there is missing or null, as it sometimes is)."""
    reads.append((report, start, end, max_age_days))
    out = {}
    for d, lines in DAYS.items():
        for pid, x in lines.items() if start <= d <= end else ():
            if (kind == "goalie") != (pid > 200):
                continue
            r = out.setdefault(pid, {"playerId": pid, "gamesPlayed": 0})
            r["gamesPlayed"] += 1
            if kind == "goalie":
                f = {"gamesStarted": 1, "wins": int(x[0] == "W"), "goalsAgainst": x[1], "shotsAgainst": x[2], "saves": x[3], "shutouts": x[4], "timeOnIce": x[5]}
                r.update(goalsAgainstAverage=9.9, savePct=0.5, teamAbbrevs="NJD")
            elif report == "summary":
                f = {"goals": x[0], "assists": x[1], "points": x[0] + x[1], "penaltyMinutes": x[2], "shots": x[3], "ppPoints": x[4], "shPoints": x[5]}
                r.update(teamAbbrevs="NJD", positionCode="C")
            elif report == "realtime":
                f = {"hits": x[6], "blockedShots": x[7], "takeaways": x[8], "giveaways": 1, "totalShotAttempts": 7}
            elif report == "summaryshooting":
                f = {"satTotal": 10, "satFor": 30, "satAgainst": 20}
            else:
                f = {"ppTimeOnIce": x[10], "shTimeOnIce": x[11], "timeOnIce": 900}
            for k, v in f.items():
                r[k] = v if r.get(k) is None else r[k] + (v or 0)
    if report == "realtime":
        out.pop(102, None)   # one report without a player the others have
    return list(out.values())


def total(r, **want):
    """Whether a team's totals are exactly these (what isn't named is 0)."""
    return r == dict({k: 0 for k in SB.TOT_KEYS}, **want)


BOX = {"gameState": "LIVE", "gameType": 2, "awayTeam": {"id": 1}, "homeTeam": {"id": 6}, "playerByGameStats": {
    "awayTeam": {"forwards": [{"playerId": 101, "toi": "10:30", "goals": 1, "assists": 0, "pim": 0, "sog": 2, "hits": 1, "blockedShots": 0, "takeaways": 1}], "defense": [],
                 "goalies": [{"playerId": 201, "toi": "29:30", "goalsAgainst": 1, "shotsAgainst": 12, "saves": 11, "starter": True}]},
    "homeTeam": {"forwards": [{"playerId": 104, "toi": "00:45", "goals": 1, "sog": 3}, {"playerId": 108, "toi": "12:00", "goals": 1, "assists": 1, "sog": 2}], "defense": [],
                 "goalies": [{"playerId": 202, "toi": "10:05", "goalsAgainst": 1, "shotsAgainst": 9, "saves": 8, "starter": True}, {"playerId": 203, "toi": "19:25", "goalsAgainst": 0, "shotsAgainst": 7, "saves": 7}]}}}
REG = {"periodType": "REG"}
PLAYS = {"awayTeam": {"id": 1}, "homeTeam": {"id": 6}, "rosterSpots": [1], "plays": [   # situation: away goalie, away skaters, home skaters, home goalie
    {"typeDescKey": "goal", "situationCode": "1541", "periodDescriptor": REG, "details": {"eventOwnerTeamId": 1, "scoringPlayerId": 101}},   # the road team's power play
    {"typeDescKey": "goal", "situationCode": "1541", "periodDescriptor": REG, "details": {"eventOwnerTeamId": 6, "scoringPlayerId": 104, "assist1PlayerId": 999}},   # shorthanded
    {"typeDescKey": "goal", "situationCode": "0651", "periodDescriptor": REG, "details": {"eventOwnerTeamId": 6, "scoringPlayerId": 108}},   # into an empty net, six on six with him counted: neither
    {"typeDescKey": "goal", "situationCode": "1551", "periodDescriptor": REG, "details": {"eventOwnerTeamId": 6, "scoringPlayerId": 108, "assist1PlayerId": 104}},   # even strength
    {"typeDescKey": "goal", "situationCode": "", "periodDescriptor": REG, "details": {"eventOwnerTeamId": 6, "scoringPlayerId": 104}},   # not coded yet
    {"typeDescKey": "goal", "situationCode": "1541", "periodDescriptor": {"periodType": "SO"}, "details": {"eventOwnerTeamId": 1, "scoringPlayerId": 101}},   # a shootout goal isn't one
    {"typeDescKey": "goal", "situationCode": "154", "periodDescriptor": REG, "details": {"eventOwnerTeamId": 1, "scoringPlayerId": 101}},   # codes that can't be read
    {"typeDescKey": "goal", "situationCode": "15x1", "periodDescriptor": REG, "details": {"eventOwnerTeamId": 1, "scoringPlayerId": 101}}, {"typeDescKey": "goal"},
    {"typeDescKey": "shot-on-goal", "situationCode": "1541", "periodDescriptor": REG, "details": {"eventOwnerTeamId": 1, "scoringPlayerId": 101}}]}


def nhl_game(**k):
    return dict({"id": 9, "gameType": 2, "gameState": "LIVE", "awayTeam": {"abbrev": "NJD", "score": 1}, "homeTeam": {"abbrev": "BOS", "score": 2}, "startTimeUTC": "2026-12-18T00:00:00Z",
                 "periodDescriptor": {"number": 2, "periodType": "REG"}, "clock": {"secondsRemaining": 600, "timeRemaining": "10:00"}}, **k)


feed, gets, reads = {}, [], []


def nhl_get(url, key, max_age_days=None, retries=3):
    gets.append((url, max_age_days))
    if feed.get("down"):
        return None
    return next((v for k, v in feed.items() if k in url), None)


real = (SB.API.range_report, SB.API.get, SB.API.OFFLINE, SB.PC.day_cor, SB.PC.game_cor, SB.PC._text, FX._fetch)
try:
    SB.API.OFFLINE = False
    SB.API.range_report, SB.API.get, SB.PC._text = nhl_report, nhl_get, lambda *a, **k: ""
    no_cor = set()
    SB.PC.day_cor = lambda day, today=None, store=True: None if str(day) in no_cor else {"9": {"src": "shifts", "pl": {str(p): x[9] for p, x in DAYS.get(str(day), {}).items() if p < 200}}}
    SB.PC.game_cor = lambda gid, pbp, rows, html, regular=True: ("shifts", {101: 3, 104: -2, 108: 1})
    fx_down = []

    def fx_rosters(ep):
        if fx_down:
            raise OSError("Fantrax is down")
        return {"rosters": {t: {"rosterItems": [{"id": f, "position": p, "status": s} for f, p, s in v]} for t, v in SLOTS.items()}}

    FX._fetch = fx_rosters
    feed.update({"/score/": {"games": [nhl_game(), nhl_game(id=10, gameState="PRE", awayTeam={"abbrev": "TOR"}, homeTeam={"abbrev": "MTL"}, startTimeUTC="2026-12-18T03:00:00Z", gameScheduleState="OK"),
                                       nhl_game(id=11, awayTeam={"abbrev": "VAN"}, homeTeam={"abbrev": "SEA"}, gameScheduleState="PPD"), nhl_game(id=12, gameType=1, awayTeam={"abbrev": "LAK"}, homeTeam={"abbrev": "ANA"})]},
                 "/boxscore": BOX, "/play-by-play": PLAYS, "shiftcharts": {"data": []}})

    # the reports as rows: every field, and what a report leaves out is 0
    sk, gk = SB.range_stats("2026-12-14", "2026-12-16")
    ok(sk[101] == {"gp": 2, "g": 1, "a": 2, "pts": 3, "pim": 2, "sog": 5, "stp": 3, "hit": 2, "blk": 3, "tk": 3, "gv": 2, "att": 14, "sat": 20, "satf": 60, "sata": 40, "pp": 3, "shtoi": 1, "toi": 30, "team": "NJD", "pos": "C"},
       f"by hand: two games of one skater ({sk[101]})")
    ok(sk[102] == dict(sk[102], gp=1, stp=0, hit=0, blk=0, tk=0, gv=0, pp=0, shtoi=0, sat=10, toi=15) and set(sk) == {*range(101, 108), 150}, "by hand: a skater one report doesn't have, or has nulls for")
    ok(gk[201] == {"gp": 2, "gs": 2, "w": 1, "ga": 5, "sa": 50, "sho": 0, "gaa": 9.9, "sv": 0.5, "svs": 46, "toi": 119, "team": "NJD"}, f"by hand: two games of one goalie ({gk[201]})")
    ok({x[3] for x in reads} == {0.02} and len(reads) == 5, f"by hand: four skater reports and one of goalies, at most half an hour old ({reads})")

    bare = SB.skater_rows({7: {"playerId": 7, "gamesPlayed": 1, "goals": 1, "assists": 0, "points": 1, "penaltyMinutes": 0, "shots": 2}}, {}, {7: {"satTotal": None}}, {7: {"timeOnIce": None}})[7]
    ok(bare == {"gp": 1, "g": 1, "a": 0, "pts": 1, "pim": 0, "sog": 2, "stp": 0, "hit": 0, "blk": 0, "tk": 0, "gv": 0, "att": 0, "sat": 0, "satf": 0, "sata": 0, "pp": 0, "shtoi": 0, "toi": 0, "team": None, "pos": None}, f"a skater with nothing but the goals report ({bare})")
    ok(SB.goalie_rows([{"playerId": 8, "gamesPlayed": 1, "wins": 0, "goalsAgainst": 0, "shotsAgainst": 0, "shutouts": 0, "goalsAgainstAverage": None, "savePct": None, "timeOnIce": None}])[8]["toi"] == 0, "a goalie without ice time")
    ok([SB._sec(x) for x in ("12:05", "61:30", "00:00", None, "", "--")] == [725, 3690, 0, 0, 0, 0], "ice time in seconds, 0 when it can't be read")
    ok(SB.team_totals([("f1", "F")], WHO.get, {101: dict(sk[101], g=0)}, {}, lambda h: 1 / 3)[0] == {"tot": dict({k: 0 for k in SB.TOT_KEYS}, A=2, GA2=2, PIM=2, SOG=5, STP=3, Hit=2, Blk=3, Tk=3, Cor=0.33, SGP=2), "pl": {"*f1*": [2, 0, 2, 2, 5, 3, 2, 3, 3, 0.3]}, "active": ["*f1*"]}, "a modeled Cor is rounded")

    # Thursday 8:30 PM Eastern: three days done, one game on
    thu, cache = utc(2026, 12, 18, 1, 30), {}
    gets.clear()
    sc = SB.scoreboard(WEEKS, WHO.get, CORM, T2, {}, now=thu, log=quiet, cache=cache)
    A, B = sc["teams"]["AAA"], sc["teams"]["BBB"]
    ok((sc["week"], sc["period"], sc["from"], sc["to"], sc["final"], sc["cor"], set(sc["teams"])) == (12, 12, "2026-12-14", "2026-12-16", False, "pbp", {"AAA", "BBB"}) and "est" not in sc, f"by hand: week 12, through Wednesday ({sc['from']}..{sc['to']})")
    # (the defenseman in a forward's slot has no Pt-D, the forward in a D slot has; the injured one's 5 goals don't count)
    ok(total(A["tot"], G=3, A=4, PtD=2, GA2=10, PIM=6, SOG=10, STP=4, Hit=6, Blk=7, Tk=5, Cor=8, SGP=5, W=1, GA=6, SA=62, GGP=3, GTOI=148.5, SVx=1), f"by hand: AAA's week with the game in progress ({A['tot']})")
    ok(total(B["tot"], G=3, PtD=3, GA2=6, SOG=8, STP=1, Hit=1, SGP=2, W=1, GA=1, SA=34, SHO=1, GGP=2, GTOI=70.08), f"by hand: BBB's ({B['tot']})")
    ok(A["pl"] == {"*f1*": [3, 2, 2, 2, 7, 4, 3, 3, 4, 7], "*d2*": [1, 0, 2, 0, 1, 0, 0, 0, 0, -3], "*d3*": [1, 1, 0, 4, 2, 0, 3, 4, 1, 4], "*g1*": [3, 1, 6, 62, 0, 148.5, 1]}, f"by hand: AAA's players ({A['pl']})")
    ok(B["pl"] == {"*w4*": [2, 3, 0, 0, 8, 1, 1, 0, 0, 0], "*g2*": [2, 1, 1, 34, 1, 70.1]}, f"by hand: BBB's ({B['pl']})")
    ok(A["active"] == ["*f1*", "*d2*", "*d3*", "*g1*"] and B["active"] == ["*w4*", "*g2*", "*n8*"], f"by hand: who was in the lineups ({A['active']}, {B['active']})")
    lv = sc["live"]
    ok(lv["date"] == "2026-12-17" and lv["left"] == {"NJD": 0.5, "BOS": 0.5} and lv["on"] == ["*f1*", "*g1*", "*g2*", "*w4*"] and lv["corOk"], f"by hand: half of the game left, and who has played tonight ({lv['left']}, {lv['on']})")
    ok(lv["games"] == [{"id": 9, "a": "NJD", "h": "BOS", "as": 1, "hs": 2, "start": "2026-12-18T00:00:00Z", "st": "live", "note": "P2 10:00", "box": True},
                       {"id": 10, "a": "TOR", "h": "MTL", "as": None, "hs": None, "start": "2026-12-18T03:00:00Z", "st": "pre"}], f"by hand: tonight's games, without the postponed one and the exhibition ({lv['games']})")
    ok(lv["gl"]["101"] == ["NJD", "BOS", 0, 1, 0, 0, 2, 1, 1, 0, 1, 3] and lv["gl"]["203"] == ["BOS", "NJD", 1, 0, 0, 0, 7, 0, 19.4] and lv["gl"]["202"][3] == 1, f"by hand: tonight's lines, who started in goal ({lv['gl'].get('203')})")
    ok(gets and all(age == 0 for u, age in gets), f"by hand: the live feeds are never read from a saved copy ({[g for g in gets if g[1] != 0][:3]})")
    ok(cache["lineups"]["n"] == 12, "by hand: the locked lineups are kept for the week")
    fx_down.append(1)
    ok(SB.scoreboard(WEEKS, WHO.get, CORM, T2, {}, now=thu, log=quiet, cache=cache)["teams"] == sc["teams"], "... so Fantrax going down later in the night changes nothing")
    fx_down.clear()
    ok(SB.scoreboard(WEEKS, WHO.get, CORM, T2, {}, now=thu, log=quiet, cache={"kept": {"n": 12, "v": {"AAA": [("d3", None)]}}})["teams"] == sc["teams"], "... and Fantrax's own lineups go before the ones the last run kept")
    # an NHL report that comes back empty in the middle of a week: asked for once more, then what this run read earlier, then without
    # it, saying so (and such a week is nobody's result)
    full, asked = SB.API.range_report, []
    for gone, words in (("realtime", ["hits, blocks and takeaways"]), ("goalie", ["goalie numbers"]), ("timeonice", []), ("summary", ["skater numbers"])):
        def holes(kind, report, *a, gone=gone, **k):
            asked.append((kind, report, k.get("max_age_days")))
            return [] if gone == kind or (gone, kind) == (report, "skater") else full(kind, report, *a, **k)   # (the goalies' report is called summary too)
        SB.API.range_report = holes
        c2, said = dict(cache), []
        del asked[:]
        ok(SB.scoreboard(WEEKS, WHO.get, CORM, T2, {}, now=thu, log=quiet, cache=c2)["teams"] == sc["teams"], f"an empty {gone} report on a Thursday night: the finished days stay as this run read them before")
        ok(gone == "goalie" or [a for a in asked if a[:2] == ("skater", gone)][1:] == [("skater", gone, 0)], f"... after asking once more ({asked})")
        j = SB.scoreboard(WEEKS, WHO.get, CORM, T2, {}, now=thu, log=said.append)
        ok(j.get("gap") == words and j["final"] is False and "empty" in said[0] and (gone == "summary" or j["teams"]["AAA"]["tot"]["G"] == sc["teams"]["AAA"]["tot"]["G"]), f"... and a run that never had it says which numbers are missing ({j.get('gap')}, {said[:1]})")
    SB.API.range_report = full
    ok("gap" not in sc and "gap" not in SB.scoreboard(WEEKS, WHO.get, CORM, T2, {}, now=thu, log=quiet), "... and nothing of the kind when every report came")
    # any of the feeds without what it should have: no crash, the finished days stay, and what did come is counted
    thruA = dict(G=2, A=4, PtD=2, GA2=8, PIM=6, SOG=8, STP=3, Hit=5, Blk=7, Tk=4, Cor=5, SGP=4, W=1, GA=5, SA=50, GGP=2, GTOI=119, SVx=1)
    everything = dict(feed)
    for url, junk, box_, goals, stp, cor in (("/score/", {}, 0, 2, 3, 5), ("/score/", {"games": []}, 0, 2, 3, 5), ("/score/", {"games": [{"gameType": 2}]}, 0, 2, 3, 5), ("/boxscore", None, 0, 2, 3, 5), ("/boxscore", {"gameState": "LIVE"}, 0, 2, 3, 5),
                                             ("/boxscore", {"playerByGameStats": {"awayTeam": None, "homeTeam": {}}}, 1, 2, 3, 5), ("/play-by-play", None, 1, 3, 3, 5), ("/play-by-play", {"plays": None, "rosterSpots": None}, 1, 3, 3, 5),
                                             ("/play-by-play", dict(PLAYS, plays=[]), 1, 3, 3, 8), ("shiftcharts", None, 1, 3, 4, 8), ("shiftcharts", {"data": None}, 1, 3, 4, 8)):
        feed[url] = junk
        j = SB.scoreboard(WEEKS, WHO.get, CORM, T2, {}, now=thu, log=quiet)
        t, gm = j["teams"]["AAA"]["tot"], ((j["live"] or {}).get("games") or [{}])[0]
        ok((t["G"], t["STP"], t["Cor"], t["W"]) == (goals, stp, cor, 1) and bool(gm.get("box")) == bool(box_) and bool(gm) == (url != "/score/") and (goals == 3 or total(t, **thruA)), f"{url} answers {str(junk)[:60]}: {t}, {gm}")
        feed.update(everything)
    feed["/boxscore"] = dict(BOX, playerByGameStats={"awayTeam": {"forwards": [{"playerId": 101, "toi": "01:00"}, {"playerId": 108, "toi": None}], "goalies": [{"playerId": 201, "toi": "01:00"}]}})
    j = SB.scoreboard(WEEKS, WHO.get, CORM, T2, {}, now=thu, log=quiet)["teams"]["AAA"]["tot"]
    ok(total(j, **dict(thruA, STP=4, Cor=8, SGP=5, GGP=3, GTOI=120)), f"a boxscore with nothing but ice time: a game each, no numbers ({j})")
    feed.update(everything)
    fx_down.append(1)
    ok(SB.scoreboard(WEEKS, WHO.get, CORM, T2, {}, now=thu, log=quiet)["teams"] == {} == SB.scoreboard(WEEKS, WHO.get, CORM, T2, None, now=thu, log=quiet, cache={})["teams"], "no lineups from anywhere: no teams, and no crash")
    fx_down.clear()
    feed["/score/"] = {"games": [{k: v for k, v in nhl_game().items() if k not in ("clock", "periodDescriptor")}]}
    ok(SB.live_day(dt.date(2026, 12, 17), None, thu)["games"][0]["note"] == "P1", "a game without its clock or period")
    # Cor of the night is only as good as its worst game, in whichever order they come
    for bad in (9, 10):
        feed["/score/"] = {"games": [nhl_game(), nhl_game(id=10)]}
        SB.PC.game_cor = lambda gid, *a, bad=bad, **k: None if gid == bad else ("shifts", {101: 3, 104: -2, 108: 1})
        ok(SB.live_day(dt.date(2026, 12, 17), None, thu)["cor"] is False, "Cor missing for one of tonight's games: said so")
    # regular season or playoffs (other rules for overtime), and the HTML report only when the shift charts are thin
    asked, html_age = [], []
    SB.PC._text = lambda url, key, max_age_days=None: html_age.append(max_age_days) or ""
    SB.PC.game_cor = lambda gid, pbp, rows, html, regular=True: asked.append((len(rows), html, regular)) or ("shifts", {})
    for g_type, where, shifts in ((2, "/play-by-play", 40), (3, "/play-by-play", 41), (3, "/boxscore", 0)):
        feed.update(everything)
        feed[where] = dict(everything[where], gameType=g_type)
        if where == "/play-by-play":
            feed["/boxscore"] = {k: v for k, v in BOX.items() if k != "gameType"}
        feed["shiftcharts"] = {"data": [{"typeCode": 517}] * shifts + [{"typeCode": 505}] * 9}
        SB.live_game(9)
    ok(asked == [(49, "", True), (50, None, False), (9, "", False)], f"Cor: playoffs known from either feed; the HTML report when there are 40 shifts or fewer ({asked})")
    ok(html_age == [0, 0], "... and that is never read from a saved copy either")
    SB.PC.game_cor = lambda gid, pbp, rows, html, regular=True: ("shifts", {101: 3, 104: -2, 108: 1})
    feed.update(everything)
    # the goalies listed for tonight go with the live part; a finished game's lines are kept, one whose lines didn't come isn't
    cache = {"players": [], "sg": {"date": "2026-12-17", "hist": {"NJD": [["t", "A Goalie", "C", 201]]}, "at": thu}}
    feed["/score/"] = {"games": [nhl_game(gameState="OFF"), nhl_game(id=13)]}
    sc = SB.scoreboard(WEEKS, WHO.get, CORM, T2, {}, now=thu, log=quiet, cache=cache)
    ok(sc["live"]["sg"] == cache["sg"]["hist"] and list(cache["games"]) == [9] and sc["final"] is False, f"live: tonight's listed goalies; the finished game is kept ({list(cache['games'])})")
    cache, feed["/score/"], feed["/boxscore"] = {}, {"games": [nhl_game(gameState="OFF")]}, None
    SB.live_day(dt.date(2026, 12, 17), cache, thu); SB.live_day(dt.date(2026, 12, 17), cache, thu + dt.timedelta(minutes=16))
    feed["/boxscore"] = BOX
    ok(cache == {} and SB.live_day(dt.date(2026, 12, 17), cache, thu + dt.timedelta(hours=1))["sk"], "live: a finished game whose lines didn't come is asked for again")
    # Sunday: not final while a game is on, final with the last one, and still on Monday until the next lock
    sun = utc(2026, 12, 21, 1)
    for st, want in (("LIVE", False), ("OFF", True)):
        feed["/score/"] = {"games": [nhl_game(gameState="OFF"), nhl_game(id=13, gameState=st)]}
        ok(SB.scoreboard(WEEKS, WHO.get, CORM, T2, {}, now=sun, log=quiet)["final"] is want, f"by hand: Sunday night, the last game {st}")
    feed["/score/"] = {"games": [nhl_game(gameState="OFF")]}
    ok(SB.scoreboard(WEEKS, WHO.get, CORM, T2, {}, now=thu, log=quiet)["final"] is False, "by hand: Thursday's games over: the week goes on")
    gets.clear()
    mon = SB.scoreboard(WEEKS, WHO.get, CORM, T2, {}, now=utc(2026, 12, 21, 15), log=quiet)
    ok((mon["week"], mon["final"], mon["to"], mon["live"], gets) == (12, True, "2026-12-20", None, []), f"by hand: Monday morning, the week is over and nothing is live ({mon['week']}, {mon['final']}, {mon['to']})")
    feed.update(everything)
    # the live feeds down: the finished days stay
    feed["down"] = 1
    sc = SB.scoreboard(WEEKS, WHO.get, CORM, T2, {}, now=thu, log=quiet)
    ok(sc["live"] is None and total(sc["teams"]["BBB"]["tot"], G=2, PtD=2, GA2=4, SOG=5, Hit=1, Cor=2, SGP=1, W=1, SA=25, SHO=1, GGP=1, GTOI=60), f"by hand: no live feeds, the finished days are still there ({sc['teams']['BBB']['tot']})")
    # one of the days can't be counted: the model for the whole week. 101: 0.1 x 20 + 3 PP minutes - 2 x 1 SH minute + 0.5 x 2 games = 4
    no_cor.add("2026-12-15")
    sc = SB.scoreboard(WEEKS, WHO.get, CORM, T2, {}, now=utc(2026, 12, 17, 15), log=quiet)
    ok(sc["cor"] == "model" and sc["teams"]["AAA"]["pl"]["*f1*"][9] == 4 and sc["teams"]["AAA"]["tot"]["Cor"] == 7, f"by hand: a day without its play-by-play: the model for every skater ({sc['teams']['AAA']['tot']['Cor']})")
    no_cor.clear()
    del feed["down"]

    # when a day and a week begin: the NHL's day runs to 4 AM Eastern, a week from its lock
    ok([str(SB.game_day(x)) for x in (utc(2026, 12, 18, 8, 59), utc(2026, 12, 18, 9), utc(2026, 12, 18, 23))] == ["2026-12-17", "2026-12-18", "2026-12-18"], "by hand: the game day turns at 4 AM Eastern")
    ok([(SB.current_week(WEEKS, x) or {}).get("n") for x in (utc(2026, 12, 7, 18, 59), utc(2026, 12, 7, 19), utc(2026, 12, 14, 18, 59), utc(2026, 12, 14, 19), utc(2027, 3, 1))] == [None, 11, 11, 12, 13],
       "by hand: a week begins the minute it locks; one without a lock time never does")
    ok(SB.scoreboard(WEEKS, WHO.get, CORM, T2, {}, now=utc(2026, 12, 7, 18, 59), log=quiet) is None, "by hand: before the first lock there is no scoreboard")
    mon = SB.scoreboard(WEEKS, WHO.get, CORM, T2, {}, now=utc(2026, 12, 14, 20), log=quiet)
    ok(mon["to"] is None and mon["live"]["date"] == "2026-12-14" and mon["teams"]["AAA"]["tot"]["SGP"] == 1, "by hand: Monday evening, only tonight's game")
    old_now = os.environ.get("DP_NOW")
    os.environ["DP_NOW"] = "2026-12-18T01:30:00Z"
    ok(SB.now_utc() == thu, "DP_NOW: another time than now")
    if old_now is None:
        del os.environ["DP_NOW"]
        ok(abs((SB.now_utc() - dt.datetime.now(dt.timezone.utc)).total_seconds()) < 5, "now_utc: now")
    else:
        os.environ["DP_NOW"] = old_now

    # the week is over: Monday morning, Tuesday with a correction, Wednesday (three days on: final), Thursday (nothing is read any more)
    week = dict(G=3, A=5, PtD=3, GA2=11, PIM=6, SOG=13, STP=4, Hit=6, Blk=7, Tk=5, Cor=13, SGP=6, W=2, GA=6, SA=78, GGP=3, GTOI=179, SVx=1)
    weekB = dict(G=3, PtD=3, GA2=6, SOG=8, STP=1, Hit=1, Cor=-2, SGP=2, W=1, GA=2, SA=34, SHO=1, GGP=2, GTOI=80)
    with tempfile.TemporaryDirectory() as tmp:
        hist = lambda now, cur=None: SB.history(WEEKS[1:], WHO.get, CORM, T2, cur, raw_dir=tmp, now=now, log=quiet)
        file = lambda f="week_12.json": json.load(open(os.path.join(tmp, f), encoding="utf-8"))
        ok(hist(utc(2026, 12, 21, 8)) == [] and SB.history(WEEKS, WHO.get, CORM, T2, None, raw_dir=tmp, now=utc(2026, 12, 7, 12), log=quiet) == [], "by hand: Sunday night isn't over until 4 AM Eastern; nothing before the first lock")
        h = hist(utc(2026, 12, 21, 15))
        ok(len(h) == 1 and {k: h[0][k] for k in ("n", "from", "to", "final", "cor")} == {"n": 12, "from": "2026-12-14", "to": "2026-12-20", "final": False, "cor": "pbp"} and total(h[0]["teams"]["AAA"], **week) and total(h[0]["teams"]["BBB"], **weekB),
           f"by hand: the whole week on Monday morning, not final yet ({h})")
        r = file()
        ok(r["teams"]["AAA"]["bench"] == {"*f5*": [1, 1, 2, 0, 3, 0, 0, 0, 0, 1]} and r["teams"]["AAA"]["minors"] == {"*m6*": [1, 0, 1, 0, 0, 0, 0, 0, 0, 0]} and r["teams"]["BBB"]["bench"] == {} and "lineups" not in r,
           f"by hand: what the bench and the minors did ({r['teams']['AAA'].get('bench')}, {r['teams']['AAA'].get('minors')})")
        was = DAYS["2026-12-16"][101]
        DAYS["2026-12-16"][101] = was[:6] + (1,) + was[7:]   # the NHL gives him a hit two days later
        h = hist(utc(2026, 12, 22, 15))
        ok(h[0]["teams"]["AAA"]["Hit"] == 7 and h[0]["final"] is False, "by hand: a stat correction on Tuesday")
        h = hist(utc(2026, 12, 23, 15))
        ok(h[0]["final"] is True and total(h[0]["teams"]["AAA"], **dict(week, Hit=7)) and file()["final"] is True and "lineups" not in file(), "by hand: final on Wednesday, three days after it ended, from Fantrax's own lineups")
        reads.clear()
        DAYS["2026-12-16"][101] = was
        ok(hist(utc(2026, 12, 24, 15)) == h and not reads, "by hand: and then it stays, without asking the NHL again")
        # one of the NHL's reports comes back empty (no hits all week, or no goalies): that isn't a week, and never kept for good
        for gone in ("realtime", "timeonice", "goalie"):
            SB.API.range_report = lambda kind, report, *a, gone=gone, **k: [] if gone in (kind, report) else nhl_report(kind, report, *a, **k)
            with tempfile.TemporaryDirectory() as t2:
                said = []
                ok(SB.history(WEEKS[1:], WHO.get, CORM, T2, None, raw_dir=t2, now=utc(2026, 12, 23, 15), log=said.append) == [] and not os.listdir(t2) and "empty" in said[0], f"an empty NHL report ({gone}): the week isn't counted ({said})")
                ok(SB.week_days(WEEKS[1], WHO.get, CORM, T2, None, raw_dir=t2, now=utc(2026, 12, 23, 15), log=quiet) is None, f"... nor its days ({gone})")
                shutil.copy(os.path.join(tmp, "week_12.json"), t2)
                rec = json.load(open(os.path.join(t2, "week_12.json"))); rec["final"] = False
                json.dump(rec, open(os.path.join(t2, "week_12.json"), "w"))
                json.dump({"n": 12, "days": {"2026-12-14": {"AAA": {"SVx": 0}}}, "cor": "pbp", "svx": True}, open(os.path.join(t2, "days_12.json"), "w"))
                ok(SB.week_days(WEEKS[1], WHO.get, CORM, T2, None, raw_dir=t2, now=utc(2026, 12, 23, 15), log=quiet) == {"n": 12, "days": {"2026-12-14": {"AAA": {"SVx": 0}}}, "cor": "pbp", "svx": True}, f"... the days counted before stay too ({gone})")
                h2 = SB.history(WEEKS[1:], WHO.get, CORM, T2, None, raw_dir=t2, now=utc(2026, 12, 23, 15), log=quiet)
                ok(h2 == [dict(h[0], final=False)], f"... and an earlier count stays, not final, until the report is there ({gone})")
        SB.API.range_report = nhl_report
        # a record from before goalie saves were kept is made once more; one of an unread week is no record
        old = file()
        del old["svx"]
        json.dump(old, open(os.path.join(tmp, "week_12.json"), "w"))
        ok(hist(utc(2026, 12, 26, 15))[0]["teams"]["AAA"]["Hit"] == 6 and file()["svx"] is True, "by hand: an old record without goalie saves is counted once more")
        # the same week day by day: the days add up to the week, and a day without a game has no entry
        days = lambda now: SB.week_days(WEEKS[1], WHO.get, CORM, T2, None, raw_dir=tmp, now=now, log=quiet)
        d = days(utc(2026, 12, 17, 15))
        ok(sorted(d["days"]) == ["2026-12-14", "2026-12-15", "2026-12-16"] and d["cor"] == "pbp" and total(d["days"]["2026-12-15"]["AAA"], G=1, GA2=2, PIM=4, SOG=2, Hit=3, Blk=4, Tk=1, Cor=4, SGP=1), f"by hand: Thursday morning, three days ({sorted(d['days'])})")
        DAYS["2026-12-14"][101] = (1, 1, 2, 4, 1, 1, 3, 1, 3, 5, 120, 60)   # a hit more on the first day, days later
        d = days(utc(2026, 12, 23, 15))
        ok(sorted(d["days"]) == ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"] and all(total({k: round(sum(x[c][k] for x in d["days"].values()), 2) for k in SB.TOT_KEYS}, **w)
           for c, w in (("AAA", dict(week, Hit=7)), ("BBB", weekB))), "by hand: the five days with games add up to the week, corrections of the first one included")
        DAYS["2026-12-14"][101] = (1, 1, 2, 4, 1, 1, 2, 1, 3, 5, 120, 60)
        reads.clear()
        d2 = days(utc(2026, 12, 24, 15))
        ok(d2["days"] == d["days"] and d2["svx"] is True and {x[1] for x in reads} == {"2026-12-19", "2026-12-20"}, f"by hand: four days after it ended the days are kept; only the two empty ones are asked for again ({reads})")
        # days saved before goalie saves were kept: they are added, from the goalie report alone; a team that wasn't there then isn't now
        d = file("days_12.json")
        for c, x in ((c, x) for day in d["days"].values() for c, x in day.items()):
            del x["SVx"]
        del d["svx"], d["days"]["2026-12-18"]["BBB"]
        json.dump(d, open(os.path.join(tmp, "days_12.json"), "w"))
        reads.clear()
        d2 = days(utc(2026, 12, 30, 15))
        ok({k: x["AAA"]["SVx"] for k, x in d2["days"].items()} == {"2026-12-14": 0, "2026-12-15": 0, "2026-12-16": 1, "2026-12-17": 0, "2026-12-18": 0} and "BBB" not in d2["days"]["2026-12-18"] and d2 == file("days_12.json")
           and not [x for x in reads if x[0] != "summary" and x[1] < "2026-12-19"], f"by hand: days without goalie saves get them ({ {k: x['AAA'].get('SVx') for k, x in d2['days'].items()} })")
        # offline: what is on file, and nothing is read
        SB.API.OFFLINE = True
        reads.clear()
        ok(days(utc(2026, 12, 23, 15)) == d2 and not reads, "by hand: offline, the days on file")
        os.rename(os.path.join(tmp, "week_12.json"), os.path.join(tmp, "x.json"))
        ok(hist(utc(2026, 12, 23, 15), {"current": {"period": 12, "active": {"AAA": ["f1"]}}}) == [] and not reads and not os.path.exists(os.path.join(tmp, "week_12.json")), "by hand: offline, no week is counted")
        os.rename(os.path.join(tmp, "x.json"), os.path.join(tmp, "week_12.json"))
        SB.API.OFFLINE = False
        # a week with a day that can't be counted from its play-by-play: every day of it by the model (101 on Monday: 0.1 x 10 + 2 - 2 x 1 + 0.5 = 1.5, 102: 1.5)
        os.remove(os.path.join(tmp, "days_12.json"))
        no_cor.add("2026-12-16")
        d = days(utc(2026, 12, 23, 15))
        ok(d["cor"] == "model" and d["days"]["2026-12-14"]["AAA"]["Cor"] == 3, f"by hand: one day without its play-by-play: all days by the model ({d['cor']}, {d['days']['2026-12-14']['AAA']['Cor']})")
        no_cor.clear()
        # Fantrax down all week: the lineups the week's own record kept
        os.remove(os.path.join(tmp, "days_12.json"))
        fx_down.append(1)
        ok(total(days(utc(2026, 12, 23, 15))["days"]["2026-12-17"]["BBB"], G=1, PtD=0, GA2=2, SOG=3, STP=1, Cor=-4, SGP=1, GA=2, SA=9, GGP=1, GTOI=20), "by hand: without Fantrax, the days come from the lineups in the week's record")
        ok([file("days_12.json")["days"][d]["AAA"]["PtD"] for d in ("2026-12-14", "2026-12-15", "2026-12-18")] == [2, 1, 1], "... which has no lineup slots: a defenseman's points are Pt-D")
        # a file from before Cor was counted from play-by-play is made once more, however old; a week's record from then says "model" while it can't be
        d = file("days_12.json"); del d["cor"]; json.dump(d, open(os.path.join(tmp, "days_12.json"), "w"))
        ok(days(utc(2027, 1, 20, 15))["cor"] == "pbp" == file("days_12.json")["cor"], "by hand: an old file without counted Cor is counted once more")
        r = file(); del r["cor"]; json.dump(r, open(os.path.join(tmp, "week_12.json"), "w"))
        SB.API.OFFLINE = True
        ok(hist(utc(2026, 12, 26, 15))[0]["cor"] == "model", "by hand: an old record says how its Cor was made")
        SB.API.OFFLINE = False
        ok(hist(utc(2026, 12, 26, 15))[0]["cor"] == "pbp" == file()["cor"], "... and is counted once more")
        with tempfile.TemporaryDirectory() as t2:   # no lineups from anywhere: no days, and the NHL isn't asked
            fx_down.append(1)
            reads.clear()
            ok(SB.week_days(WEEKS[1], WHO.get, CORM, T2, None, raw_dir=t2, now=utc(2026, 12, 23, 15), log=quiet) is None and not reads and not os.listdir(t2), "by hand: a week without lineups has no days")
            fx_down.clear()
        fx_down.clear()
        # a day the NHL didn't answer for is asked for again once the week is closed; the others aren't
        d = file("days_12.json")
        del d["days"]["2026-12-16"]
        json.dump(d, open(os.path.join(tmp, "days_12.json"), "w"))
        reads.clear()
        d = days(utc(2026, 12, 30, 15))
        ok("2026-12-16" in d["days"] and {x[1] for x in reads if x[0] == "realtime"} == {"2026-12-16", "2026-12-19", "2026-12-20"}, f"by hand: a missing day is read later ({[x[1] for x in reads]})")

    # tonight's games in every state: what the page says, how much is left, and which are read again
    def tonight(g, now=thu, cache=None):
        feed["/score/"] = {"games": [nhl_game(**g)]}
        gets.clear()
        o = SB.live_day(dt.date(2026, 12, 17), cache, now)
        return o["games"][0]["st"], o["games"][0].get("note"), o["left"].get("NJD")
    per = lambda n, t="REG": {"number": n, "periodType": t}
    for g, want in (({"gameState": "FUT"}, ("pre", None, None)), ({"periodDescriptor": per(1), "clock": {"secondsRemaining": 1200, "timeRemaining": "20:00"}}, ("live", "P1 20:00", 1)),
                    ({"periodDescriptor": per(1), "clock": {"secondsRemaining": 0, "timeRemaining": "00:00", "inIntermission": True}}, ("live", "P1 int", round(2 / 3, 3))),
                    ({"gameState": "CRIT", "periodDescriptor": per(3), "clock": {"secondsRemaining": 300, "timeRemaining": "05:00"}}, ("live", "P3 05:00", round(5 / 60, 3))),
                    ({"periodDescriptor": per(4, "OT"), "clock": {"secondsRemaining": 100, "timeRemaining": "01:40"}}, ("live", "OT 01:40", 0)), ({"periodDescriptor": per(5, "SO"), "clock": {}}, ("live", "SO", 0)),
                    ({"gameState": "FINAL"}, ("final", "Final", 0)), ({"gameState": "OFF", "periodDescriptor": per(4, "OT")}, ("final", "Final/OT", 0)), ({"gameState": "OFF", "periodDescriptor": per(5, "SO")}, ("final", "Final/SO", 0))):
        got = tonight(g)
        ok(got == want, f"by hand: a game {g}: {got}, not {want}")
    # a finished game is read again for 20 minutes, for the scorers' corrections, then no more
    cache, seen = {}, []
    for m in (0, 3, 14, 17, 19, 21, 24, 60):
        tonight({"gameState": "OFF"}, thu + dt.timedelta(minutes=m), cache)
        seen.append((m, any("/boxscore" in u for u, _ in gets)))
    ok(seen == [(0, True), (3, True), (14, True), (17, True), (19, True), (21, False), (24, False), (60, False)], f"by hand: when a finished game is read again ({seen})")
    # a shutout: only when it's over, only without a goal, only for a goalie who played it alone
    def goalies(state, **k):
        g = dict(BOX["playerByGameStats"]["awayTeam"]["goalies"][0], **k)
        feed["/boxscore"] = dict(BOX, gameState=state, playerByGameStats=dict(BOX["playerByGameStats"], awayTeam=dict(BOX["playerByGameStats"]["awayTeam"], goalies=[g])))
        r = SB.live_game(9)["gk"]
        return r[201]["w"], r[201]["sho"], r[203]["sho"]
    ok([goalies("LIVE", goalsAgainst=0), goalies("OFF", goalsAgainst=0, decision="W"), goalies("OFF", goalsAgainst=1, decision="L"), goalies("FINAL", goalsAgainst=0, decision="O")] == [(0, 0, 0), (1, 1, 0), (0, 0, 0), (0, 1, 0)],
       "by hand: a win and a shutout, only once the game is over; two goalies share none")
    feed["/boxscore"] = BOX

    # the next puck drop: from tonight's games, else from the schedule
    ok(SB.next_puck_drop({"live": {"games": [{"st": "live", "start": "2026-12-18T00:00:00Z"}, {"st": "pre", "start": "2026-12-18T03:30:00Z"}, {"st": "pre", "start": "2026-12-18T03:00:00Z"}, {"st": "pre", "start": "soon"}, {"st": "pre"}]}}, thu)
       == utc(2026, 12, 18, 3), "next puck drop: the earliest of tonight's that hasn't begun")
    f = lambda t, **k: dict({"gameType": 2, "gameState": "FUT", "startTimeUTC": t}, **k)
    feed["/schedule/2026-12-17"] = {"gameWeek": [{"games": [f("2026-12-18T00:00:00Z"), f("2026-12-18T01:15:00Z", gameState="LIVE"), f("2026-12-18T01:20:00Z", gameType=1), f("2026-12-18T01:25:00Z", gameScheduleState="PPD"), {"gameType": 2, "gameState": "FUT"}, f("?")]},
                                                 {"games": [f("2026-12-19T00:00:00Z", gameScheduleState="OK"), f("2026-12-19T00:30:00Z", gameState="PRE", gameType=3)]}]}
    ok(SB.next_puck_drop({"live": None}, thu) == utc(2026, 12, 19), f"next puck drop: from the schedule, not a game under way, postponed, long due or an exhibition ({SB.next_puck_drop(None, thu)})")
    feed["/schedule/2026-12-17"]["gameWeek"][0]["games"].append(f("2026-12-18T01:12:00Z", gameState="PRE", gameType=3))
    ok(SB.next_puck_drop(None, thu) == utc(2026, 12, 18, 1, 12), "next puck drop: one that was due 18 minutes ago and hasn't been marked as begun")
    feed.pop("/schedule/2026-12-17")
    ok(SB.next_puck_drop(None, thu) is None, "next puck drop: no schedule, none")
    feed["/schedule/2026-12-17"] = {"gameWeek": [{"games": [f("2026-12-18T01:09:30Z")]}, {}]}
    ok(SB.next_puck_drop({"live": {"games": None}}, thu) is None, "next puck drop: one that was due 20 and a half minutes ago isn't waited for")
    feed["/schedule/2026-12-17"] = {"gameWeek": [{"games": [f("2026-12-18T01:45:00Z")]}]}
    ok(SB.next_puck_drop({"live": {"games": [{"st": "pre", "start": "2026-12-18T03:00:00Z"}]}}, thu) == utc(2026, 12, 18, 3), "next puck drop: tonight's games are enough, the schedule isn't asked")
    feed.pop("/schedule/2026-12-17")

    # the lineups of a week: Fantrax's when it sends every team, else the nightly snapshot's for that very week, else none
    snap12 = {"current": {"period": 12, "active": {"AAA": ["f1"]}}}
    for ans in ({}, {"rosters": None}, {"rosters": {"t1": {"rosterItems": [{"id": "f1", "status": "ACTIVE"}]}}}, None, []):
        FX._fetch = lambda ep, ans=ans: ans
        with contextlib.redirect_stdout(io.StringIO()):
            ok([SB.period_lineups(12, T2, x) for x in (snap12, {"current": {"period": 11, "active": {"AAA": ["f1"]}}}, {"current": {"period": 12}}, {}, None)] == [{"AAA": [("f1", None)]}, None, None, None, None], f"a week's lineups when Fantrax answers {str(ans)[:50]}")
    FX._fetch = lambda ep: {"rosters": {t: {"rosterItems": [{"id": f, "position": "F", "status": "ACTIVE"}, {"id": "b" + f, "status": "RESERVE"}]} for t, f in (("t1", "a"), ("t2", "b"))}}
    with contextlib.redirect_stdout(io.StringIO()) as said:
        ok(SB.period_lineups(12, {"t1": {}, "t2": None}) == {"t1": [("a", "F")], "t2": [("b", "F")]} == SB.period_lineups(12, {}) and not said.getvalue(), "lineups: teams without a short name go by their id")
    ok(SB.period_bench(12, {"t1": {}, "t2": None}) == {"t1": {"bench": [("ba", None)], "minors": []}, "t2": {"bench": [("bb", None)], "minors": []}}, "the bench, by team id too")
    was = FX._fetch, FX.LEAGUE_SERVER
    FX._fetch = lambda ep: (_ for _ in ()).throw(AssertionError("Fantrax asked"))
    with contextlib.redirect_stdout(io.StringIO()) as said:
        SB.API.OFFLINE = True
        ok(SB.period_bench(12, T2) is None and SB.period_lineups(12, T2, snap12) == {"AAA": [("f1", None)]} and not said.getvalue(), "offline: Fantrax isn't asked for the bench or the lineups")
        SB.API.OFFLINE, FX.LEAGUE_SERVER = False, "https://league.example.com"
        ok(SB.period_bench(12, T2) is None and SB.period_lineups(12, T2, {"lineups": {"12": {"AAA": [["f1", "D"]]}}}) == {"AAA": [("f1", "D")]} and not said.getvalue(), "a league on its own server: nor there")
    FX._fetch, FX.LEAGUE_SERVER = was
    FX._fetch = lambda ep: {"rosters": None}
    ok(SB.period_bench(12, T2) is None, "the bench when Fantrax sends no rosters: none")
    for ans in (None, [], "busy", {"rosters": []}, {"rosters": {"t1": None}}, {"rosters": {"t1": {"rosterItems": [{"status": "RESERVE"}]}}}):
        FX._fetch = lambda ep, ans=ans: ans
        with contextlib.redirect_stdout(io.StringIO()):
            ok(SB.period_bench(12, T2) is None, f"the bench when Fantrax answers {str(ans)[:50]}: none, and no crash")
    ok([SB.plan({"live": {"games": [{"st": "pre", "start": f"2026-12-18T{t}Z"}]}}, thu, 3600) for t in ("01:33:59", "01:34:30", "02:34:00", "02:34:01")] == [("poll", 0), ("wait", 30), ("wait", 3600), ("done", 0)], "plan: there four minutes before the puck drops")
finally:
    SB.API.range_report, SB.API.get, SB.API.OFFLINE, SB.PC.day_cor, SB.PC.game_cor, SB.PC._text, FX._fetch = real

# 16b. The lineups kept from before: the last run's (only this week's own, and all of them) and the snapshot's
good = {"week": 12, "teams": {"AAA": {"active": ["*a*", "*b*"]}, "BBB": {"active": ["*c*"]}}}
ok(SB.kept_lineups(good, T2) == {"n": 12, "v": {"AAA": [("a", None), ("b", None)], "BBB": [("c", None)]}}, "kept lineups: the last file's")
ok([SB.kept_lineups(x, t) for x, t in ((None, T2), ({}, T2), (dict(good, est={"period": 11}), T2), (dict(good, week=None), T2), (dict(good, teams={}), {}), (dict(good, teams=None), None), (good, dict(T2, t3={"code": "CCC"})), (good, dict(T2, t3=None)),
    (dict(good, teams=dict(good["teams"], BBB={"active": []})), T2))] == [None] * 9, "kept lineups: not an estimate's, nor with a team missing or empty")
ok(SB.kept_lineups(good, None) and SB.kept_lineups(dict(good, teams={"t9": {"active": ["*a*"]}}), {"t9": None}), "kept lineups: teams by id when they have no short name")
ok(SB.last_lineups({"current": {"period": 11, "active": {"AAA": ["a"]}}}) == (11, {"AAA": [("a", None)]}) and [SB.last_lineups(x) for x in (None, {}, {"current": None}, {"current": {"period": 11}}, {"current": {"active": {"AAA": ["a"]}}})] == [(None, None)] * 5,
   "last lineups: the snapshot's, with their week, or none")
with tempfile.TemporaryDirectory() as tmp:
    for T in (None, {}, {"AAA": {}}, {"AAA": {"active": ["*a*"]}, "BBB": {"active": []}}):
        json.dump({"teams": T}, open(os.path.join(tmp, "week_09.json"), "w"))
        ok(SB.stored_lineups(tmp, 9) is None, f"stored lineups: a record without every team's lineup is no record ({T})")
ok([SB.fx_period(x, utc(2026, 12, 21, 19)) for x in (None, {"periods": None}, {"periods": [{"n": 1}, {"n": 2, "start": "?"}, {"n": 13, "start": "2026-12-21T14:00:00.0-0500"}, {"n": 14, "start": "2026-12-28T14:00:00.0-0500"}]})] == [None, None, 14],
   "fx period: the minute a week locks the next one is meant; periods without a start are passed over")
for what, ros_ in (("a team with nobody", {"t0": {"rosterItems": None}}), ("no rosters", None)):
    ok(SB.fx_overlay(13, lambda ep: {"period": 13, "rosters": dict(league()["rosters"], **ros_) if ros_ else None} if "Rosters" in ep else STAND, TEAMS) is None, f"fx overlay: {what}: nothing")
odd = league()
odd["rosters"]["t0"]["rosterItems"] += [{"id": "", "position": "F"}, {"id": "nc", "contract": None}]
del odd["period"]
asked = []
o = SB.fx_overlay(None, lambda ep: asked.append(ep) or (odd if "Rosters" in ep else {"error": 1}), None)
ok(o["period"] is None and "period" not in asked[0] and o["standings"] is None and [x["id"] for x in o["rosters"]["t0"]["rosterItems"][50:]] == ["nc"] and SB.fx_overlay(13, lambda ep: odd if "Rosters" in ep else [])["standings"] is None
   and SB.fx_overlay(13, lambda ep: odd if "Rosters" in ep else [])["period"] == 13, "fx overlay: no period asked for or named; a row without a player and standings that aren't a list are left out")
teams = {"a": {}, "b": {}}
pick = lambda y, r, o, w: {"year": y, "round": r, "originalOwnerTeamId": o, "currentOwnerTeamId": w}
ok(SB.fx_picks(lambda ep: {"futureDraftPicks": [pick("2027", "1", "a", "b"), pick(2027, 1, "b", "b"), pick(2027, 2, "a", "a"), pick(2027, 2, "b", "gone"), pick(2028, 1, "a", "a"), pick(2028, 1, "b", "b"), pick(2028, 1, "c", "b")]}, teams)
   == {"picks": {"rounds": ["2027-1"], "moved": [[2027, 1, "a", "b"]]}}, "fx picks: a round with an owner or a team the league doesn't have isn't used")
ok(SB.fx_picks(lambda ep: {"futureDraftPicks": [pick(2027, 1, "a", "a"), pick(2027, 1, "b", "a")]}, teams)["picks"]["moved"] == [[2027, 1, "b", "a"]], "fx picks: one team can own them all")

# 16c. A run that starts mid-evening takes over tonight's listed goalies and this week's lineups from the file the last one wrote
with tempfile.TemporaryDirectory() as tmp:
    out, took = os.path.join(tmp, "score.json"), []
    real = (SB._published, SB.scoreboard, SB.next_puck_drop, SB.fx_refresh)
    try:
        SB._published = lambda: ({"weeks": [], "corModel": [1]}, {}, {"teams": T2})
        SB.scoreboard = lambda *a, cache=None, **k: took.append(json.loads(json.dumps(cache))) or None
        SB.next_puck_drop, SB.fx_refresh = (lambda sc, now: None), (lambda *a, **k: False)
        for last in (dict(good, live={"date": D, "sg": {"NJD": [["t", "A Goalie", "C", 1]]}}), dict(good, live={"date": D}), dict(good, live=None), None):
            json.dump(last, open(out, "w"))
            SB.session(out, None, log=quiet)
    finally:
        SB._published, SB.scoreboard, SB.next_puck_drop, SB.fx_refresh = real
    kept = {"n": 12, "v": {"AAA": [["a", None], ["b", None]], "BBB": [["c", None]]}}
    ok(took == [{"kept": kept, "sg": {"date": D, "hist": {"NJD": [["t", "A Goalie", "C", 1]]}, "at": None}}, {"kept": kept}, {"kept": kept}, {"kept": None}], f"a new run takes over from the last one's file ({took})")

# 17. Starting another run (this job's successor, the refresh): asked for as GitHub wants it, tried three times
import urllib.request  # noqa: E402
real, sent, naps, answers = (urllib.request.urlopen, time.sleep), [], [], []
keep = {k: os.environ.pop(k, None) for k in ("GITHUB_REPOSITORY", "GH_TOKEN", "DP_LIVE_WORKFLOW", "DP_LIVE_REF")}


class Answer:
    def read(self):
        return b""


def opened(req, timeout=None):
    sent.append((req.full_url, req.get_method(), json.loads(req.data), req.get_header("Authorization")))
    if answers and answers.pop(0) == "down":
        raise OSError("503")
    return Answer()


try:
    urllib.request.urlopen, time.sleep = opened, naps.append
    ok(SB.redispatch(quiet) is False and not sent, "another run: not without a repository and a token (a run by hand)")
    os.environ["GITHUB_REPOSITORY"] = "o/r"
    ok(SB.redispatch(quiet) is False and not sent, "another run: nor without the token")
    del os.environ["GITHUB_REPOSITORY"]
    os.environ["GH_TOKEN"] = "tok"
    ok(SB.redispatch(quiet) is False and not sent, "another run: nor a token without the repository")
    os.environ["GITHUB_REPOSITORY"] = "o/r"
    ok(SB.redispatch(quiet) is True and sent == [("https://api.github.com/repos/o/r/actions/workflows/live-score.yml/dispatches", "POST", {"ref": "main"}, "Bearer tok")] and not naps, f"another run: this job's successor, on main ({sent})")
    answers[:] = ["down", "down", "ok"]
    ok(SB.redispatch(quiet, "refresh-data.yml") is True and len(sent) == 4 and "/refresh-data.yml/" in sent[-1][0] and naps == [5, 10], f"another run: tried again when GitHub doesn't answer ({naps})")
    answers[:] = ["down"] * 9
    ok(SB.redispatch(quiet) is False and len(sent) == 7 and naps == [5, 10, 5, 10], "another run: three times, then it says so")
finally:
    urllib.request.urlopen, time.sleep = real
    for k, v in keep.items():
        os.environ.pop(k, None)
        if v is not None:
            os.environ[k] = v

# 18. The live file is written again only when more than its time stamp changed
with tempfile.TemporaryDirectory() as tmp:
    p = os.path.join(tmp, "score.json")
    ok([SB._write_if_changed(x, p) for x in ({"asOf": "1", "week": 1}, {"asOf": "2", "week": 1}, {"asOf": "3", "week": 2})] == [True, False, True] and json.load(open(p)) == {"asOf": "3", "week": 2}, "live file: written when something changed")
    open(p, "w").write('{"week": 2')
    ok(SB._write_if_changed({"asOf": "4", "week": 2}, p) is True and json.load(open(p))["asOf"] == "4", "live file: a broken one is written again")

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
