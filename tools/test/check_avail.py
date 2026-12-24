"""Checks for availability() in tools/build_data.py (p.av): a finished week is read again until a build three or more
days after it ended has read it, a stored week survives an empty answer, and a traded player's weeks are measured
against the team he played for (from the game logs). Fourth data audit, 2026-12-18.

    python tools/test/check_avail.py
"""
import datetime as dt
import json
import os
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import build_data as B  # noqa: E402

n = fails = 0


def ok(cond, msg):
    global n, fails
    n += 1
    if not cond:
        fails += 1
        print("FAIL", msg)


D = dt.date
start = D(2026, 10, 5)   # a Monday
weeks = [{"n": 1, "po": 0, "start": "2026-10-05", "end": "2026-10-11"},
         {"n": 2, "po": 0, "start": "2026-10-12", "end": "2026-10-18"},
         {"n": 3, "po": 0, "start": "2026-10-19", "end": "2026-10-25"}]
# AAA plays 4 games a week, BBB 2 in week 1 and 3 in week 2
sched = {"AAA": [[d] for d in (0, 2, 4, 6, 7, 9, 11, 13, 14, 16)], "BBB": [[d] for d in (1, 3, 8, 10, 12, 15)]}
# player 1: 2 of AAA's 4 games in week 1, traded, then all 3 of BBB's in week 2. Player 2: AAA all along, every game.
# Player 3: no games in week 1, then games for both teams in week 2.
players = {
    "p1": {"id": "p1", "nhl": 1, "nt": "BBB", "t": "AAA", "kind": "S", "n": "One Player", "pos": "C", "p26": [84] + [0] * 10},
    "p2": {"id": "p2", "nhl": 2, "nt": "AAA", "t": "AAA", "kind": "S", "n": "Two Player", "pos": "C", "p26": [84] + [0] * 10},
    "p3": {"id": "p3", "nhl": 3, "nt": "AAA", "t": "AAA", "kind": "S", "n": "Three Player", "pos": "C", "p26": [84] + [0] * 10},
    # one name, one club, a forward and a defenseman (as Vancouver's Elias Petterssons): the same games
    "p4": {"id": "p4", "nhl": 4, "nt": "AAA", "t": "AAA", "kind": "S", "n": "Twin Name", "pos": "C", "p26": [84] + [0] * 10},
    "p5": {"id": "p5", "nhl": 5, "nt": "AAA", "t": "AAA", "kind": "S", "n": "Twin Name", "pos": "D", "p26": [84] + [0] * 10},
}
games = {1: [(0, "AAA"), (2, "AAA"), (8, "BBB"), (10, "BBB"), (12, "BBB")],
         2: [(d, "AAA") for d in (0, 2, 4, 6, 7, 9, 11, 13, 14, 16)],
         3: [(8, "BBB"), (9, "AAA"), (11, "AAA")],
         4: [(d, "AAA") for d in (7, 9, 11, 13)],
         5: [(d, "AAA") for d in (7, 9, 11, 13)]}

tmp = tempfile.mkdtemp()
B.AV_DIR, B.GL_DIR, B.RESEARCH = os.path.join(tmp, "avail"), os.path.join(tmp, "gl"), os.path.join(tmp, "research")
os.makedirs(B.GL_DIR)
os.makedirs(B.RESEARCH)
for pid, gl in games.items():
    for day, team in gl:
        path = os.path.join(B.GL_DIR, (start + dt.timedelta(days=day)).isoformat() + ".json")
        x = json.load(open(path)) if os.path.exists(path) else {"s": {}, "g": {}}
        x["s"][str(pid)] = [team, "", 0]
        json.dump(x, open(path, "w"))


def gp_in(pid, s, e):
    return sum(1 for day, _ in games[pid] if s <= start + dt.timedelta(days=day) <= e)


calls, answer = [], {"on": True}


def fake_report(kind, report, s, e, game_type=2, max_age_days=0.02):
    calls.append((kind, s, e))
    if kind != "skater" or not answer["on"]:
        return []
    s, e = D.fromisoformat(s), D.fromisoformat(e)
    return [{"playerId": pid, "gamesPlayed": gp_in(pid, s, e)} for pid in games if gp_in(pid, s, e)]


B.API.range_report = fake_report


def stored():
    return json.load(open(os.path.join(B.AV_DIR, "weeks.json")))


def run(today):
    del calls[:]
    return B.availability(players, sched, start, weeks, today)


# _gl_teams: one team, two teams in a range
t = B._gl_teams(D(2026, 10, 5), D(2026, 10, 11))
ok(t.get("1") == "AAA" and t.get("2") == "AAA" and "3" not in t, "game-log teams for week 1 (none for a player with no games)")
t = B._gl_teams(D(2026, 10, 5), D(2026, 10, 18))
ok(t.get("1") == "AAA,BBB" and t.get("3") == "AAA,BBB", "two teams over a range are both listed")

# Oct 19: weeks 1 and 2 are over (week 2 ended last night), week 3 hasn't had a game counted yet
out, out_long, _ = run(D(2026, 10, 19))
W = stored()
ok(set(W) == {"1", "2"} and W["1"]["f"] == "2026-10-19" and W["2"]["f"] == "2026-10-19", "finished weeks stored with the date that read them")
# weights: week 2 1, week 1 0.5; prior 2 games at 1.0 (84 projected GP)
# player 1: week 1 against AAA's 4 games (he played 2; BBB had only 2, which read as a full week), week 2 BBB 3 of 3
ok(abs(out[1] - round((2 + 0.5 * 2 + 3) / (2 + 0.5 * 4 + 3), 3)) < 1e-9, "traded player's week 1 measured against the team he played for (%s)" % out[1])
ok(abs(out[2] - 1.0) < 1e-9, "a player who played every game is at 1.0 (%s)" % out[2])
# player 3: no games in week 1 (his team now, AAA: 0 of 4); two teams in week 2: his team now (AAA: 3 of 4)
ok(abs(out[3] - round((2 + 0.5 * 0 + 3) / (2 + 0.5 * 4 + 4), 3)) < 1e-9, "no games, and two teams in one week: his team now (%s)" % out[3])

# the morning after a week's first night: BBB (day 15) hasn't played yet, so nothing is known about its players that
# wasn't known the night before. The new week used to count as a whole one from its first day, which halved everything
# before it: values jumped every Tuesday for teams that had only been off (Victor Eklund, Dec 21 -> 22, 2026)
sun, sun_long = out, out_long
out, out_long, _ = run(D(2026, 10, 20))
ok(out[1] == sun[1] and out_long[1] == sun_long[1], "no game played, nothing changes on the first Tuesday of a week (%s -> %s)" % (sun[1], out[1]))
# AAA has played 1 of its 2 games: player 3 sat it out, and the weeks before moved back by half a week
ok(abs(out[3] - round((2 + 0.5 ** 0.5 * 3) / (2 + 0.5 ** 1.5 * 4 + 0.5 ** 0.5 * 4 + 1), 3)) < 1e-9, "half the week's games played: earlier weeks half a week older (%s)" % out[3])

# a copy read the day after the week ended, one game short (as week 11 on 2026-12-14), is read again and corrected
W["2"]["gp"]["2"] = [3, ""]
json.dump(W, open(os.path.join(B.AV_DIR, "weeks.json"), "w"))
out, _, _ = run(D(2026, 10, 21))
ok(any(c[1] == "2026-10-12" for c in calls), "week 2 read again (stored the day after it ended)")
ok(not any(c[1] == "2026-10-05" for c in calls), "week 1 not read again (read 8+ days after it ended)")
ok(stored()["2"]["gp"]["2"][0] == 4 and stored()["2"]["f"] == "2026-10-21", "the late game is picked up")
ok(abs(out[2] - 1.0) < 1e-9, "and his availability is back to 1.0 (%s)" % out[2])

# settled: read on Oct 21 (3 days after week 2 ended) -> kept from then on
run(D(2026, 10, 22))
ok(not any(c[1] in ("2026-10-05", "2026-10-12") for c in calls), "weeks read 3+ days after they ended are kept")
ok(any(c[1] == "2026-10-19" for c in calls), "the week in progress is always read")

# an empty answer (the API down) keeps a stored week instead of wiping it
W = stored()
W["2"]["f"] = "2026-10-19"
json.dump(W, open(os.path.join(B.AV_DIR, "weeks.json"), "w"))
answer["on"] = False
out, _, _ = run(D(2026, 10, 22))
ok(stored()["2"]["gp"] == W["2"]["gp"], "an empty answer leaves the stored week alone")
# player 2 played every game: 4 of 4 in the stored weeks 1 (0.5) and 2 (1). Week 3 couldn't be read, so it says nothing
# about anyone (it read as 0 of AAA's 2 until 2026-12-22)
ok(abs(out[2] - 1.0) < 1e-9, "a week that couldn't be read isn't a week missed (%s)" % out.get(2))
# player 1: the stored weeks are still used, 2 of AAA's 4, then 3 of BBB's 3
ok(abs(out[1] - round((2 + 0.5 * 2 + 3) / (2 + 0.5 * 4 + 3), 3)) < 1e-9, "the stored week is still used, and an unread week ages nothing (%s)" % out.get(1))
answer["on"] = True

# the NHL's player report trails last night's late game (2026-12-22 06:07 UTC, Carolina at Vegas): on Oct 22 AAA's game
# of Oct 21 (day 16) is on the schedule and played, its player stats aren't in. Nobody missed it
late = {pid: list(g) for pid, g in games.items()}
games[2] = [x for x in games[2] if x[0] != 16]
out, _, _ = run(D(2026, 10, 22))
ok(abs(out[2] - 1.0) < 1e-9, "a game whose stats aren't in yet is nobody's missed game (%s)" % out[2])
# player 3 did miss AAA's Oct 19 game (day 14), which is in: week 3 counts 0 of 1, and with 1 of AAA's 2 games played the
# earlier weeks have moved back half a week
w3 = (2 + 0.5 ** 0.5 * 3) / (2 + 0.5 ** 1.5 * 4 + 0.5 ** 0.5 * 4 + 1)
ok(abs(out[3] - round(w3, 3)) < 1e-9, "a game that is in still counts against who sat it out (%s)" % out[3])
games.update(late)
out, _, _ = run(D(2026, 10, 22))
ok(abs(out[3] - round((2 + 0.5 * 3) / (2 + 1 + 2 + 2), 3)) < 1e-9, "and both games count once the stats are in (%s)" % out[3])

# the injury history: a listed week is left out for the player the listing means. Since 2026-12-18 an entry carries
# DFO's position group, which tells the two Twin Names apart; older three-field entries still count (fifth data audit)
base, _, _ = run(D(2026, 10, 22))
ok(base[4] == base[5], "the two Twin Names start equal (%s, %s)" % (base[4], base[5]))
json.dump({"2026-10-06": [["Twin Name", "AAA", "IR", "F"], ["One Player", "BBB", "IR"]],
           "2026-10-08": [["Twin Name", "AAA", "IR", "F"]]}, open(os.path.join(B.AV_DIR, "injury_days.json"), "w"))
out, _, _ = run(D(2026, 10, 22))
ok(out[4] > base[4], "the forward's hurt week 1 is left out (%s -> %s)" % (base[4], out[4]))
ok(out[5] == base[5], "the defenseman's isn't (%s -> %s)" % (base[5], out[5]))
ok(out[1] != base[1], "a three-field entry still counts (%s -> %s)" % (base[1], out[1]))
json.dump({"2026-10-06": [["Twin Name", "AAA", "IR"]]}, open(os.path.join(B.AV_DIR, "injury_days.json"), "w"))
out, _, _ = run(D(2026, 10, 22))
ok(out[4] == base[4] and out[5] == base[5], "a listing that can't say which Twin Name counts for neither")

# career NHL games (graduation) come from the season lines, not from the page's own total, which the NHL updates hours later
line = lambda season, gp, league="NHL", kind=2: {"season": season, "gamesPlayed": gp, "leagueAbbrev": league, "gameTypeId": kind}  # noqa: E731
page = {"careerTotals": {"regularSeason": {"gamesPlayed": 83}},
        "seasonTotals": [line(B.SEASON_ID - 10001, 50), line(B.SEASON_ID - 10001, 12, "AHL"), line(B.SEASON_ID - 10001, 7, kind=3), line(B.SEASON_ID, 20), line(B.SEASON_ID, 14)]}
ok(B.career_games(page) == (50, 34), "career games before and in this season, two teams in one season, no AHL or playoffs: %s" % (B.career_games(page),))
ok(B.career_games({}) == (0, 0), "a page with no season lines")

print(f"{n - fails}/{n} checks passed")
sys.exit(1 if fails else 0)
