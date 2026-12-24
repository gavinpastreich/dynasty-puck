"""Assertions for the Fantrax sync's change detection (cap space changing hands, weekly scores). Exits non-zero on failure.
    python tools/test/check_fantrax.py
"""
import os
import re
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import fantrax_api as FX  # noqa: E402

fails = n = 0


def ok(cond, msg):
    global fails, n
    n += 1
    if not cond:
        fails += 1
        print("FAIL", msg)


T = ["A", "B", "C", "D", "E"]
base = {t: 104_000_000 for t in T}


def caps(**kw):
    c = dict(base)
    for t, v in kw.items():
        c[t] = 104_000_000 + int(v * 1e6)
    return c


def pairs(ev):
    return sorted((e["from"], e["to"], e["amt"]) for e in ev)


ok(FX.cap_base(base) == 104_000_000, "league cap = the figure most teams have")
ok(FX.cap_base(caps(A=4, B=-4)) == 104_000_000, "league cap unchanged by two teams trading cap")
ok(FX.cap_moves(base, base, "2026-11-13") == [], "no change, no events")
# one trade
ev = FX.cap_moves(base, caps(A=-4, B=4), "2026-11-13")
ok(pairs(ev) == [("A", "B", 4_000_000)], "sender's cap down, receiver's up -> one move A to B")
ok(ev[0]["type"] == "cap" and ev[0]["d"] == "2026-11-13" and ev[0]["id"] == "cap-2026-11-13-A-B", "event shape")
# two trades the same night: equal amounts pair up
ev = FX.cap_moves(base, caps(A=-4, B=4, C=-3.5, D=3.5), "d")
ok(pairs(ev) == [("A", "B", 4_000_000), ("C", "D", 3_500_000)], "two trades in one night are paired by amount")
# on top of earlier cap trades: only the change is logged
ev = FX.cap_moves(caps(A=-4, B=4), caps(A=-4, B=2.5, C=1.5), "d")
ok(pairs(ev) == [("B", "C", 1_500_000)], "only the change since the last snapshot is logged")
# one sender, two receivers
ev = FX.cap_moves(base, caps(A=-5, B=3, C=2), "d")
ok(pairs(ev) == [("A", "B", 3_000_000), ("A", "C", 2_000_000)], "one sender split across two receivers")
# a team sending cap back the other way
ev = FX.cap_moves(caps(A=-4, B=4), base, "d")
ok(pairs(ev) == [("B", "A", 4_000_000)], "cap handed back is a move the other way")
# the whole league's cap changing (new season) is not a trade
ev = FX.cap_moves(base, {t: 113_500_000 for t in T}, "d")
ok(ev == [], "a league-wide cap change logs nothing")
ev = FX.cap_moves(caps(A=-4, B=4), {t: 113_500_000 for t in T}, "d")
ok(pairs(ev) == [("B", "A", 4_000_000)], "new season: last season's traded cap unwinds")
# one-sided change (commissioner adjustment): logged without a partner
ev = FX.cap_moves(base, caps(A=2), "d")
ok(len(ev) == 1 and ev[0]["from"] is None and ev[0]["to"] == "A" and ev[0]["amt"] == 2_000_000, "one-sided increase is logged with no sender")
ev = FX.cap_moves(base, caps(A=-2), "d")
ok(len(ev) == 1 and ev[0]["to"] is None and ev[0]["from"] == "A", "one-sided decrease is logged with no receiver")
# every dollar is accounted for
old, new = caps(A=-1, B=1), caps(A=-6, B=2.5, C=3, D=0.5)
ev = FX.cap_moves(old, new, "d")
net = {t: 0 for t in T}
for e in ev:
    if e["to"]:
        net[e["to"]] += e["amt"]
    if e["from"]:
        net[e["from"]] -= e["amt"]
ok(all(net[t] == new[t] - old[t] for t in T), "moves add up to each team's change")
# diff_moves only compares caps when the older snapshot has them
ok(FX.diff_moves({"rosters": {}, "picks": []}, {"rosters": {}, "picks": [], "caps": caps(A=-4, B=4)}, "d") == [],
   "first snapshot with caps logs nothing (no earlier caps to compare)")
ok(pairs(FX.diff_moves({"rosters": {}, "picks": [], "caps": base}, {"rosters": {}, "picks": [], "caps": caps(A=-4, B=4)}, "d")) ==
   [("A", "B", 4_000_000)], "diff_moves includes cap moves")

# ADP: draft positions under the cutoff only (from 280 up = rarely or never drafted), ids kept as Fantrax gives them
rows = [{"id": "02f9l", "ADP": 1.6}, {"id": "04lc0", "ADP": 13.8}, {"id": "x1", "ADP": 290.5}, {"id": "x2", "ADP": 10000.0},
        {"id": "x3", "ADP": None}, {"id": "x4", "ADP": "12"}, {"id": "", "ADP": 5}, {"id": "x5", "ADP": True}, {"id": "x6", "ADP": 279.994}]
m = FX.adp_map(rows)
ok(m == {"02f9l": 1.6, "04lc0": 13.8, "x6": 279.99}, f"adp_map keeps real draft positions only ({m})")
ok(FX.adp_map(None) == {} and FX.adp_map([]) == {}, "adp_map: nothing in, nothing out")
ok(FX.adp_map({"error": "rate limited"}) == {} and FX.adp_map(["x", None, {"id": "a1", "ADP": 3}]) == {"a1": 3.0}, "adp_map: an error object or junk rows")
ok(FX.adp_map(rows, max_adp=10) == {"02f9l": 1.6}, "adp_map: cutoff")

# standings after each week -> each matchup's official score
def stand(**kw):
    return [{"t": t, "W": v[0], "L": v[1], "T": v[2]} for t, v in kw.items()]


ok(FX.standings_week(stand(A=[9, 5, 1], B=[5, 9, 1])) == 1, "standings_week: 15 results each = one week")
ok(FX.standings_week(stand(A=[20, 9, 1], B=[9, 20, 1])) == 2, "standings_week: two weeks")
ok(FX.standings_week(stand(A=[9, 5, 1], B=[5, 9, 0])) is None, "standings_week: teams disagree -> None")
ok(FX.standings_week(stand(A=[0, 0, 0], B=[0, 0, 0])) is None and FX.standings_week([]) is None, "standings_week: nothing played")
ok(FX.standings_week(stand(A=[9, 5, 2], B=[5, 9, 2])) is None, "standings_week: not a whole week")
wk = {}
ok(FX.archive_week({"fetched": "t1", "standings": stand(A=[9, 5, 1], B=[5, 9, 1])}, wk) == 1 and wk["1"]["st"]["A"] == [9, 5, 1], "archive_week files week 1")
FX.archive_week({"fetched": "t2", "standings": stand(A=[10, 4, 1], B=[4, 10, 1])}, wk)   # a stat correction before week 2 is final
ok(wk["1"]["at"] == "t2" and wk["1"]["st"]["A"] == [10, 4, 1], "archive_week: the latest snapshot for a week wins")
ok(FX.archive_week({"fetched": "t3", "standings": stand(A=[10, 4, 2], B=[4, 10, 1])}, wk) is None and "2" not in wk, "archive_week: mid-week or odd standings are not filed")
FX.archive_week({"fetched": "t4", "standings": stand(A=[13, 15, 2], B=[15, 13, 2])}, wk)
sc = FX.week_scores(wk)
ok(sc == {1: {"A": [10, 4, 1], "B": [4, 10, 1]}, 2: {"A": [3, 11, 1], "B": [11, 3, 1]}}, f"week_scores: differences of consecutive weeks ({sc})")
ok(FX.week_scores({"2": wk["2"]}) == {}, "week_scores: a week without the one before it is skipped")
ok(FX.week_scores({"1": wk["1"], "2": {"at": "x", "st": {"A": [9, 19, 2], "B": [19, 9, 2]}}}) == {1: {"A": [10, 4, 1], "B": [4, 10, 1]}},
   "week_scores: a week with a negative change (a correction to an earlier week) is skipped")


# ---- the app's league server as the source (tools/app-server/feed.js -> fetch_league_server, server_lineups)
import json  # noqa: E402
import threading  # noqa: E402
from http.server import BaseHTTPRequestHandler, HTTPServer  # noqa: E402


def feed(n=120):
    ros = {f"p{i:03d}": {"gm": "AB"[i % 2], "ct": "BID", "sal": 1_000_000 + i, "slot": "A", "pos": "F",
                         "cy": [1.0, 1.0, "UFA", None, None, None, None], "term": 2, "signed": 2026} for i in range(n)}
    return {"source": "league-server", "fetched": "2026-12-13T06:00:00+00:00", "v": 7, "period": 12, "current": None,
            "league": {"id": "", "url": "", "name": "t"}, "teams": {"A": {"code": "A", "name": "A", "div": "E"}, "B": {"code": "B", "name": "B", "div": "W"}},
            "periods": [{"n": 1, "start": "2026-09-29T21:00:00+00:00", "end": "2026-10-04"}], "rosters": ros,
            "names": {k: {"n": k, "t": "TOR", "pos": "F"} for k in ros}, "caps": {"A": 104_000_000, "B": 104_000_000}, "picks": [],
            "standings": [], "lineups": {"11": {"A": [["p000", "F"], ["p002", "D"]], "B": [["p001", "G"]]}}}


ok(FX.check_feed(feed()) is not None, "check_feed: a whole league passes")
for bad, why in ((dict(feed(), source="fantrax"), "not the league server's"), (feed(50), "a half-empty league"),
                 ({k: v for k, v in feed().items() if k != "rosters"}, "no rosters")):
    try:
        FX.check_feed(bad)
        ok(False, f"check_feed refuses {why}")
    except ValueError:
        ok(True, f"check_feed refuses {why}")
f2 = feed()
f2["rosters"]["p005"] = dict(f2["rosters"]["p005"], gm="ZZZ")
f3 = feed()
f3["rosters"]["p006"] = dict(f3["rosters"]["p006"], cy=[1.0])
for bad, why in ((f2, "a player on a team that isn't in the league"), (f3, "contract years that aren't 7 seasons")):
    try:
        FX.check_feed(bad)
        ok(False, f"check_feed refuses {why}")
    except ValueError:
        ok(True, f"check_feed refuses {why}")

KEY = "k" * 32
seen = []


class Feed(BaseHTTPRequestHandler):
    def do_GET(self):
        seen.append((self.path, self.headers.get("Authorization")))
        good = self.path == "/api/feed" and self.headers.get("Authorization") == f"Bearer {KEY}"
        body = json.dumps(feed() if good else {"error": "the feed takes the league's feed key"}).encode()
        self.send_response(200 if good else 401)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *a):
        pass


srv = HTTPServer(("127.0.0.1", 0), Feed)
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{srv.server_port}"
got = FX.fetch_league_server(url, KEY)
ok(len(got["rosters"]) == 120 and seen[-1] == ("/api/feed", f"Bearer {KEY}"), "fetch_league_server reads /api/feed with the key")
try:
    FX.fetch_league_server(url, "wrong")
    ok(False, "fetch_league_server: a wrong key fails")
except Exception as e:
    ok("401" in str(e), f"fetch_league_server: a wrong key fails ({e})")
for u, k, why in (("http://league.example.com", KEY, "plain http to another machine (the key would travel in the clear)"),
                  (url, "", "no key")):
    try:
        FX.fetch_league_server(u, k)
        ok(False, f"fetch_league_server refuses {why}")
    except ValueError:
        ok(True, f"fetch_league_server refuses {why}")
srv.shutdown()
ok(FX.server_lineups(11, feed()) == {"A": [("p000", "F"), ("p002", "D")], "B": [("p001", "G")]}, "server_lineups: a week's locked starters from the snapshot")
ok(FX.server_lineups(3, feed()) is None, "server_lineups: a week the app didn't lock has none")
import scoreboard as SB  # noqa: E402
ok(SB.period_lineups(11, {}, feed()) == {"A": [("p000", "F"), ("p002", "D")], "B": [("p001", "G")]},
   "the scoreboard takes a league server snapshot's lineups (not Fantrax's)")

# Dec 16, 2026: Fantrax started answering requests without a key with {"error": ...}; the build took that for an empty
# league and logged 622 drops. A refusal or a feed without a whole league must keep the last good snapshot.
import datetime as dt  # noqa: E402
import json  # noqa: E402
import tempfile  # noqa: E402
KEYMSG = {"error": {"onScreen": False, "code": "WARNING", "message": "This API requires an API key. Request one at https://www.fantrax.com/developer"}}
ok(FX.refused(KEYMSG).startswith("This API requires an API key"), "refused: the key error")
ok(FX.refused([{"id": "a"}]) == "" and FX.refused({"rosters": {}}) == "" and FX.refused(None) == "", "refused: real answers are not refusals")
_key = FX.API_KEY
FX.API_KEY = ""
ok(FX.url("getLeagueInfo?leagueId=x") == FX.BASE + "getLeagueInfo?leagueId=x", "url: no key, no key parameter")
FX.API_KEY = "k 1"
ok(FX.url("getLeagueInfo?leagueId=x").endswith("?leagueId=x&apiKey=k+1") and FX.url("getPlayerIds").endswith("getPlayerIds?apiKey=k+1"),
   "url: the key is added (and escaped) after any other parameters")
FX.API_KEY = _key
with tempfile.TemporaryDirectory() as tmp:
    # sync() against a refusing or empty feed: the committed snapshot and moves stay as they were
    paths = (FX.SNAP, FX.MOVES, FX.WEEKS, FX.MATCHUPS, FX.MATCHUPS_UNREAD)
    FX.SNAP, FX.MOVES, FX.WEEKS, FX.MATCHUPS, FX.MATCHUPS_UNREAD = (os.path.join(tmp, f) for f in ("snap.json", "moves.json", "weeks.json", "mw.json", "mu.json"))
    _ns = FX.newer_season
    FX.newer_season = lambda fetch=None: None  # no network in the tests
    prev = {"fetched": "2026-12-15T12:32:56+00:00", "rosters": {"p%d" % i: {"team": "A"} for i in range(600)}, "teams": {"A": {}}}
    json.dump(prev, open(FX.SNAP, "w"))
    json.dump([{"d": "2026-12-14", "type": "add"}], open(FX.MOVES, "w"))
    before = open(FX.SNAP).read() + open(FX.MOVES).read()
    _fs, _off = FX.fetch_snapshot, FX.API.OFFLINE
    FX.API.OFFLINE = False
    for label, fake in (("refused", lambda: (_ for _ in ()).throw(FX.FantraxRefused(KEYMSG["error"]["message"]))),
                        ("empty league", lambda: {"fetched": "2026-12-16T01:00:00+00:00", "rosters": {}, "teams": {}, "picks": [], "standings": [], "names": {}}),
                        ("partial feed", lambda: {"fetched": "2026-12-16T01:00:00+00:00", "rosters": {"p1": {"team": "A"}}, "teams": {"A": {}}, "picks": [], "standings": [], "names": {}})):
        FX.fetch_snapshot = fake
        said = []
        snap, mv = FX.sync(log=said.append)
        ok(snap == prev and mv == [{"d": "2026-12-14", "type": "add"}] and open(FX.SNAP).read() + open(FX.MOVES).read() == before
           and any("using snapshot from 2026-12-15" in x for x in said), f"sync keeps the last good snapshot on a {label} answer ({said})")
    # each change carries the snapshot before it and the one that showed it: it was made in between (the hometown
    # discount checks that window against the trade deadline instead of guessing from the night it was seen)
    ok(abs(FX.gap_days("2026-12-15T12:32:56+00:00", "2026-12-20T01:00:00+00:00") - 4.52) < 0.01 and FX.gap_days("x", None) == 0,
       "gap_days: days between two snapshots (0 when one can't be read)")
    full = lambda when, team0: {"fetched": when, "rosters": dict({"p%d" % i: {"gm": "A", "ct": "BID", "sal": 1} for i in range(1, 600)}, p0={"gm": team0, "ct": "BID", "sal": 1}),
                                "teams": {"A": {}, "B": {}}, "picks": [], "standings": [], "names": {}}
    json.dump(full("2026-12-15T12:32:56+00:00", "A"), open(FX.SNAP, "w")); json.dump([], open(FX.MOVES, "w"))
    _aw = FX.archive_week; FX.archive_week = lambda s_, w_: False
    FX.fetch_snapshot = lambda: full("2026-12-20T01:00:00+00:00", "B")
    snap, mv = FX.sync(log=lambda *a: None)
    ok([(m["type"], m["d"], m.get("prev"), m.get("seen")) for m in mv] == [("move", "2026-12-20", "2026-12-15T12:32:56+00:00", "2026-12-20T01:00:00+00:00")],
       f"a move seen after 4 nights with no snapshot: made between the last good snapshot and this one ({mv})")
    FX.fetch_snapshot = lambda: full("2026-12-21T01:00:00+00:00", "A")
    snap, mv = FX.sync(log=lambda *a: None)
    ok([(m["type"], m.get("prev"), m.get("seen")) for m in mv[1:]] == [("move", "2026-12-20T01:00:00+00:00", "2026-12-21T01:00:00+00:00")],
       "... and one seen the next night: a one-night window")
    ok(json.load(open(FX.MOVES)) == mv, "... both kept in the moves log with their times")
    FX.archive_week = _aw
    FX.fetch_snapshot, FX.API.OFFLINE = _fs, _off
    FX.SNAP, FX.MOVES, FX.WEEKS, FX.MATCHUPS, FX.MATCHUPS_UNREAD = paths
    FX.newer_season = _ns

# weeks the standings can't score (several weeks passed between two snapshots: no key from Dec 16, 2026) come from
# Fantrax's matchup scores, one request per missing week, read from categoryWins / categoryLosses / categoryTies
CODES = {"t1": {"code": "A"}, "t2": {"code": "B"}, "t3": {"code": "C"}, "t4": {"code": "D"}}
cd = lambda tid: (CODES.get(tid) or {}).get("code") or tid
side = lambda tid, w, l, t, **kw: dict({"id": tid, "name": "x", "score": w, "categoryWins": w, "categoryLosses": l, "categoryTies": t}, **kw)
MS = {"period": 12, "matchups": [{"away": side("t1", 8, 6, 1), "home": side("t2", 6, 8, 1),
                                  "categories": [{"name": "G", "away": {"value": 9, "outcome": "WIN"}, "home": {"value": 7, "outcome": "LOSS"}}]},
                                 {"away": side("t3", 7, 7, 1), "home": side("t4", 7, 7, 1), "categories": []}]}
ok(FX.matchup_record(MS, cd, 4) == {"A": [8, 6, 1], "B": [6, 8, 1], "C": [7, 7, 1], "D": [7, 7, 1]}, "matchup_record: each team's category record")
nest = {"matchups": [{"away": {"team": {"id": "t1"}, "categoryWins": "8", "categoryLosses": "6", "categoryTies": "1"},
                      "home": {"team": {"id": "t2"}, "categoryWins": "6", "categoryLosses": "8", "categoryTies": "1"}}]}
ok(FX.matchup_record(nest, cd, 2) == {"A": [8, 6, 1], "B": [6, 8, 1]}, "matchup_record: the team id inside a team object, numbers as text")
ok(FX.matchup_record(MS, cd, 5) is None, "matchup_record: a team missing -> None")
bad = json.loads(json.dumps(MS)); bad["matchups"][0]["away"]["categoryTies"] = 2
ok(FX.matchup_record(bad, cd, 4) is None, "matchup_record: not a whole week (16 results) -> None")
dup = json.loads(json.dumps(MS)); dup["matchups"][1]["away"]["id"] = "t1"
ok(FX.matchup_record(dup, cd, 4) is None, "matchup_record: one team with two different records -> None")
noid = json.loads(json.dumps(MS)); del noid["matchups"][0]["away"]["id"]
ok(FX.matchup_record(noid, cd, 4) is None, "matchup_record: a record with no team -> None")
ok(FX.matchup_record(KEYMSG, cd, 4) is None and FX.matchup_record({"matchups": []}, cd, 4) is None and FX.matchup_record(None, cd, 4) is None,
   "matchup_record: a refusal or nothing -> None")
lay = {"matchups": [{"awayTeamId": "t1", "awayCategoryWins": 8}]}
ok(FX.matchup_record(lay, cd, 2) is None, "matchup_record: a layout it doesn't know -> None, never a guess")

st11 = {str(k): {"at": "x", "st": {"A": [k * 8, k * 6, k], "B": [k * 6, k * 8, k], "C": [k * 7, k * 7, k], "D": [k * 7, k * 7, k]}} for k in range(1, 12)}
snap14 = {"fetched": "2027-01-05T10:20:00+00:00", "teams": CODES,
          "standings": [{"t": "A", "W": 14 * 8, "L": 14 * 6, "T": 14}, {"t": "B", "W": 14 * 6, "L": 14 * 8, "T": 14},
                        {"t": "C", "W": 14 * 7, "L": 14 * 7, "T": 14}, {"t": "D", "W": 14 * 7, "L": 14 * 7, "T": 14}]}
wk14 = dict(st11); FX.archive_week(snap14, wk14)
ok(FX.missing_weeks(snap14, wk14, {}) == [12, 13, 14], "missing_weeks: the weeks between two snapshots three weeks apart")
ok(FX.missing_weeks(snap14, wk14, {"12": {}}) == [13, 14], "missing_weeks: a week already on file isn't asked again")
ok(FX.missing_weeks(snap14, st11, {}) == [12, 13, 14] and FX.missing_weeks({"standings": []}, st11, {}) == [], "missing_weeks: none before the first whole week")
with tempfile.TemporaryDirectory() as tmp:
    paths = (FX.MATCHUPS, FX.MATCHUPS_UNREAD)
    FX.MATCHUPS, FX.MATCHUPS_UNREAD = os.path.join(tmp, "mw.json"), os.path.join(tmp, "mu.json")
    asked, said = [], []
    def fetch(ep):
        asked.append(ep)
        return dict(MS, period=int(ep.split("period=")[1]))
    have = FX.fill_weeks(snap14, wk14, log=said.append, fetch=fetch)
    ok([a.split("period=")[1] for a in asked] == ["12", "13", "14"] and all(a.startswith("getMatchupScores?leagueId=" + FX.LEAGUE_ID + "&") for a in asked),
       f"fill_weeks: one matchup-scores request per missing week ({asked})")
    ok(sorted(have) == ["12", "13", "14"] and have["13"]["sc"]["A"] == [8, 6, 1] and json.load(open(FX.MATCHUPS)) == have, "fill_weeks: each week's record is kept")
    asked.clear()
    FX.fill_weeks(snap14, wk14, log=said.append, fetch=fetch)
    ok(asked == [], "fill_weeks: nothing asked again once the weeks are on file")
    os.remove(FX.MATCHUPS); asked.clear()
    FX.fill_weeks(snap14, wk14, log=said.append, fetch=lambda ep: asked.append(ep) or lay)
    u = json.load(open(FX.MATCHUPS_UNREAD))
    ok(len(asked) == 1 and not os.path.exists(FX.MATCHUPS) and u["week"] == 12 and u["answer"] == lay, "fill_weeks: an answer it can't read is kept for a fix and nothing is filed")
    asked.clear()
    FX.fill_weeks(snap14, wk14, log=said.append, fetch=fetch, now=FX._ts(u["at"]) + dt.timedelta(hours=19))
    ok(asked == [], "... and not asked again for 20 hours")
    FX.fill_weeks(snap14, wk14, log=said.append, fetch=fetch, now=FX._ts(u["at"]) + dt.timedelta(hours=21))
    ok(len(asked) == 3, "... then tried again")
    os.remove(FX.MATCHUPS); os.remove(FX.MATCHUPS_UNREAD); asked.clear()
    have = FX.fill_weeks(snap14, wk14, log=said.append, fetch=lambda ep: dict(fetch(ep), period=11))
    ok(have == {} and not os.path.exists(FX.MATCHUPS), "fill_weeks: another week's scores are not filed as this week's")
    have = FX.fill_weeks(snap14, wk14, log=said.append, fetch=lambda ep: (_ for _ in ()).throw(FX.FantraxRefused("This API requires an API key")))
    ok(have == {} and not os.path.exists(FX.MATCHUPS), "fill_weeks: a refusal files nothing")
    FX.MATCHUPS, FX.MATCHUPS_UNREAD = paths

# a league renewed for a new season gets a new id (getLeagueSeasons): the Data page tells the commissioner
NEW = {"seasons": [{"year": 2027, "leagueId": "newid2027"}, {"year": 2026, "leagueId": FX.LEAGUE_ID}]}
ok(FX.newer_season(lambda ep: NEW) == {"year": 2027, "leagueId": "newid2027"}, "newer_season: a renewed season")
ok(FX.newer_season(lambda ep: {"seasons": [{"year": 2026, "leagueId": FX.LEAGUE_ID}, {"year": 2025, "leagueId": "old"}]}) is None, "newer_season: this is the newest")
ok(FX.newer_season(lambda ep: {"seasons": [{"year": 2027, "leagueId": "a"}, {"year": 2026, "leagueId": "b"}]}) is None, "newer_season: this league not in the list -> None")
ok(FX.newer_season(lambda ep: KEYMSG) is None and FX.newer_season(lambda ep: (_ for _ in ()).throw(OSError("down"))) is None, "newer_season: refused or down -> None")

# summer: the league id already points at the renewed league, HQ is still on the season that ended
def _lg(year, **caps_):
    ts = {t: {"code": t} for t in ("A", "B", "C")}
    return {"league": {"id": f"l{year}", "season": year}, "teams": ts, "rosters": {"p": {"gm": "A"}}, "picks": [], "periods": [year], "period": 1,
            "current": None, "standings": [{"t": "A", "W": year}], "caps": {t: 104 + caps_.get(t, 0) if year == 2026 else 113 + caps_.get(t, 0) for t in ts}, "fetched": "x"}
h0, h1 = _lg(2026, A=2, B=-2), _lg(2027, B=3, C=-3)
h1["rosters"]["p"]["gm"] = "B"
hs = FX.hold_season(h0, h1, 2026)
ok(hs["rosters"]["p"]["gm"] == "B" and hs["periods"] == [2026] and hs["standings"][0]["W"] == 2026 and hs["league"]["season"] == 2026, "renewed league, HQ not moved yet: its rosters, last season's calendar and standings")
ok(hs["caps"] == h0["caps"] and hs["ahead"]["caps"] == {"A": 113, "B": 116, "C": 110} and FX.cap_moves(h0["caps"], hs["caps"], "x") == [], "... no made-up cap trades; its caps are kept for next season")
again = FX.hold_season(hs, _lg(2027), 2026)
ok(again["periods"] == [2026] and again["ahead"]["year"] == 2027, "... and the same the night after")
ok("ahead" not in FX.hold_season(h0, _lg(2027), 2027) and "ahead" not in FX.hold_season(h0, _lg(2026), 2026), "HQ on the league's own season: nothing held")
bad = _lg(2027); bad["teams"]["A"]["code"] = None
try:
    FX.hold_season(h0, bad, 2026); ok(False, "a renewed league without short names is refused")
except FX.FantraxRefused:
    ok(True, "a renewed league without short names is refused: the last good rosters stay")

# the deadline's night: the timer's starts are hours late here, so the run that lands within six hours of it waits for its moment
import datetime as dt  # noqa: E402
import deadline_eve as DE  # noqa: E402
U = lambda s: dt.datetime.fromisoformat(s)
crons = re.findall(r'cron: "(\d+) ([\d,]+) \* \* \*"', open(os.path.join(DE.ROOT, ".github", "workflows", "deadline-eve.yml"), encoding="utf-8").read())
starts = [(int(h), int(m)) for m, hs in crons for h in hs.split(",")]
for cfg_dl in ("2027-01-29T23:59:00-05:00", "2027-03-12T23:59:00-05:00", "2027-03-20T23:59:00-04:00"):   # (winter, the eve of the clocks' change, summer time)
    c, end = {"hometownDiscount": {"tradeDeadline": cfg_dl}}, U(cfg_dl).astimezone(dt.timezone.utc)
    for late in range(0, 421, 20):   # every start that many minutes late: December 2026 had three to seven hours
        go = []
        for back in (-1, 0, 1, 2):
            for h, m in starts:
                t = dt.datetime(end.year, end.month, end.day, h, m, tzinfo=dt.timezone.utc) - dt.timedelta(days=back) + dt.timedelta(minutes=late)
                w = DE.wait_for(DE.minutes_left(c, t))
                if w is not None:
                    go.append((end - t).total_seconds() / 60 - w)
        ok(go and any(30 <= x <= DE.BEFORE for x in go) and all(0 < x <= DE.BEFORE for x in go) and len(go) <= 3, f"deadline eve ({cfg_dl}), the timer {late} minutes late: the refresh starts 40 minutes before ({go})")
ok(DE.wait_for(DE.minutes_left(c, U("2027-03-20T12:00:00+00:00"))) is None and DE.wait_for(-1) is None and DE.wait_for(None) is None, "deadline eve: any other day, or too late: nothing")
ok(DE.BEFORE + DE.WAIT_MAX > 0 and DE.WAIT_MAX + 5 < 355, "deadline eve: the longest wait fits in the job's time limit")
ok(DE.minutes_left({}, U("2027-01-30T04:17:00+00:00")) is None and DE.minutes_left({"hometownDiscount": {"tradeDeadline": "2027-01-29"}}, U("2027-01-30T04:17:00+00:00")) is None,
   "deadline eve: no deadline, or one without a time zone: nothing runs")
tries, naps = [], []


def busy():
    tries.append(1)
    if len(tries) < 3:
        raise OSError("GitHub busy")


dl = json.load(open(os.path.join(DE.ROOT, "config", "league.json"), encoding="utf-8"))["hometownDiscount"]["tradeDeadline"]
import contextlib, io  # noqa: E401,E402
with contextlib.redirect_stdout(io.StringIO()):
    code = DE.main([], now=U(dl) - dt.timedelta(minutes=200), sleep=naps.append, go=busy)
ok(code == 0 and len(tries) == 3 and naps[0] == 160 * 60, f"deadline eve: waits 160 of 200 minutes, then asks until GitHub takes it ({naps}, {len(tries)} tries)")

# the API key never shows in a printed address (a failed fetch prints its address)
import nhl_api as NA  # noqa: E402
for raw in ("abc123", "a+b/c=="):
    u = FX.BASE + "getAdp?sport=NHL&" + __import__("urllib.parse").parse.urlencode({"apiKey": raw})
    r = NA.redact(u)
    ok(raw not in r and __import__("urllib.parse").parse.quote_plus(raw) not in r and r.endswith("apiKey=***") and "sport=NHL" in r, f"redact: the key is blanked ({r})")
ok(NA.redact(FX.BASE + "getStandings?leagueId=x&apiKey=k1&period=3") == FX.BASE + "getStandings?leagueId=x&apiKey=***&period=3", "redact: only the key's value goes")
ok(NA.redact("https://api-web.nhle.com/v1/player/8478402/landing") == "https://api-web.nhle.com/v1/player/8478402/landing", "redact: an address without a key is unchanged")
import contextlib, io, tempfile  # noqa: E401,E402
_open, _cache = NA.urllib.request.urlopen, NA.CACHE
def _down(*a, **k):
    raise OSError("network down")
NA.urllib.request.urlopen, NA.CACHE = _down, tempfile.mkdtemp()
buf = io.StringIO()
with contextlib.redirect_stdout(buf):
    got = NA.get(FX.BASE + "getPlayerIds?sport=NHL&apiKey=SECRET%2Bkey", "redact_test", retries=1)
NA.urllib.request.urlopen, NA.CACHE = _open, _cache
ok(got is None and "fetch failed" in buf.getvalue() and "SECRET" not in buf.getvalue(), f"a failed fetch prints its address without the key ({buf.getvalue().strip()})")

# a snapshot says whether it was read with the key (the build passes it on: the page asks for fx.json only then)
_f, _c, _key = FX._fetch, FX.cached, FX.API_KEY
FX._fetch = lambda ep: {"rosters": {}} if ep.startswith("getTeamRosters") else [] if ep.startswith("getStandings") else {}
FX.cached = lambda ep, key, max_age_days=1: {}
FX.API_KEY = "k1"
s_key = FX.fetch_snapshot()
FX.API_KEY = ""
s_nokey = FX.fetch_snapshot()
FX._fetch, FX.cached, FX.API_KEY = _f, _c, _key
ok(s_key.get("keyed") is True and s_nokey.get("keyed") is False, f"a snapshot records whether it was read with the key ({s_key.get('keyed')}, {s_nokey.get('keyed')})")

# ---- trade history: separate trades processed the same night stay separate (build_data.split_trades, seventh data audit)
import build_data as BD  # noqa: E402


def _mv(a, b, k="x"):
    return {"from": a, "to": b, "what": k}


def _groups(mvs):
    return sorted(sorted({t for m in g for t in (m["from"], m["to"])}) for g in BD.split_trades(mvs))


ok(_groups([_mv("A", "B"), _mv("B", "A"), _mv("A", "C"), _mv("C", "A")]) == [["A", "B"], ["A", "C"]],
   "trades: a hub of two-way swaps (A-B, A-C) is two trades")
ok(_groups([_mv("A", "B"), _mv("B", "A"), _mv("A", "C"), _mv("C", "A"), _mv("B", "C")]) == [["A", "B", "C"]],
   "trades: a deal where the other two teams also send something is one three-team trade")
ok(_groups([_mv("N", "M"), _mv("M", "N"), _mv("M", "B"), _mv("N", "B"), _mv("B", "N")]) == [["B", "M", "N"]],
   "trades: a three-team deal with a one-way leg stays one trade (Nov 12, 2026)")
ok(_groups([_mv("A", "B"), _mv("C", "A")]) == [["A", "B", "C"]], "trades: a three-way cycle stays one trade")
ok(_groups([_mv("A", "B"), _mv("B", "A"), _mv("C", "D"), _mv("D", "C")]) == [["A", "B"], ["C", "D"]], "trades: unconnected swaps are separate")
ok(_groups([_mv("A", "B"), _mv("B", "A"), _mv("A", "C"), _mv("C", "A"), _mv("A", "D"), _mv("D", "A")]) == [["A", "B"], ["A", "C"], ["A", "D"]],
   "trades: a hub with three spokes is three trades")

# a trade whose two sides reached Fantrax's rosters on different nights is one trade, dated by its first part (it was a
# one-way move on the first night and a trade with "nothing listed" on the other side on the second)
def _ev(day, a, b, typ="move", run=0, **k):
    prev = (__import__("datetime").date.fromisoformat(day) - __import__("datetime").timedelta(days=1)).isoformat()
    return dict({"d": day, "id": k.get("n", "x"), "type": typ, "from": a, "to": b, "prev": prev + "T10:17:00+00:00", "seen": f"{day}T{5 + 5 * run:02d}:17:00+00:00"}, **k)


def _logged(moves):
    L = {"trades": []}
    with contextlib.redirect_stdout(io.StringIO()):
        BD.add_logged_trades(L, moves)
    return [(t["date"], "/".join(t["teams"]), len(t["moves"])) for t in L["trades"]], L["trades"]


_A, _B = _ev("2027-01-13", "A", "B", n="p1"), _ev("2027-01-14", "B", "A", n="p2")
_pick = _ev("2027-01-14", "B", "A", "pick", n="2027 R2 (B)", year=2027, round=2, orig="B")
got, T = _logged([_A, _B, _pick])
ok(got == [("2027-01-13", "A/B", 3)] and T[0]["prev"] == _A["prev"] and T[0]["seen"] == _A["seen"] and T[0]["rest"] == _B["seen"], f"trades: two halves a night apart are one trade, seen when the first was ({got})")
ok(_logged([_A])[0] == [], "trades: a player going one way with nothing back is a waiver claim")
ok(_logged([_A, dict(_B, d="2027-01-18", seen="2027-01-18T05:17:00+00:00")])[0] == [], "trades: one-way moves five days apart are not a trade")
ok(_logged([_A, _ev("2027-01-14", "C", "A", n="p2")])[0] == [], "trades: one-way moves between other teams are not joined")
got = _logged([_A, _ev("2027-01-13", "B", "A", n="p3"), _ev("2027-01-14", "A", "B", n="p4")])[0]
ok(got == [("2027-01-13", "A/B", 2)], f"trades: a lone player the night after a finished trade stays out of it ({got})")
got = _logged([_A, _ev("2027-01-13", "B", "A", n="p3"), _pick])[0]
ok(got == [("2027-01-13", "A/B", 3)], f"trades: a pick the night after joins the trade those teams made ({got})")
got = _logged([_A, _ev("2027-01-13", "B", "A", n="p3"), _ev("2027-01-14", "A", "B", n="p4"), _ev("2027-01-14", "B", "A", n="p5")])[0]
ok(sorted(got) == [("2027-01-13", "A/B", 2), ("2027-01-14", "A/B", 2)], f"trades: two full trades on two nights stay two ({got})")

# dead cap: a player traded with his contract and dropped by the new team costs that team, once (the team that traded him
# away paid too: it was still his team on the contract sheet)
_sheet = [{"gm": BD.CFG["teams"][0]["code"], "name": "Test Player", "ct": "BID", "yrs": [5.8, 5.8, "RFA", None, None, None, None]}]
_g1, _g2 = BD.team_code(_sheet[0]["gm"]), BD.CFG["teams"][1]["code"]
_pl = lambda gm, ct="BID", sal=5800000: {"*t1*": {"n": "Test Player", "gm": gm, "ct": ct, "sal": sal, "c": {"y": [5.8, 5.8, "RFA", None, None, None, None]}}}
_mv1 = {"d": "2027-01-13", "id": "t1", "type": "move", "from": _g1, "to": _g2, "ct": "BID", "sal": 5800000, "n": "Test Player"}
_dr = {"d": "2027-01-16", "id": "t1", "type": "drop", "from": _g2, "to": None, "ct": "BID", "sal": 5800000, "n": "Test Player"}


def _dead(pl, mv):
    with contextlib.redirect_stdout(io.StringIO()):
        return [(p["gm"], p["amt"][:3]) for p in BD.cap_penalties(pl, _sheet, mv) if p["n"] == "Test Player"]


_half = [2.9, 2.9, 0]
ok(_dead(_pl(_g2), [_mv1]) == [], "dead cap: a traded player still on his new team costs nobody")
ok(_dead(_pl(None), [_mv1, _dr]) == [(_g2, _half)], f"dead cap: the team that dropped him pays, not the one that traded him ({_dead(_pl(None), [_mv1, _dr])})")
_fa = _dead(_pl("X", "FA", 1000000), [_mv1, _dr])
ok(_fa == [(_g2, _half)], f"dead cap: picked up by a third team on a new deal, his old one still costs the team that dropped him, every year of it ({_fa})")
ok(_dead(_pl(None), [dict(_dr, **{"from": _g1})]) == [(_g1, _half)], "dead cap: never traded, his own team pays")

# an error message that quotes the key (Fantrax's own words, or Python refusing a key with a line break) never shows it
import io as _io2  # noqa: E402
import urllib.request as _ur  # noqa: E402
_k, _open = FX.API_KEY, _ur.urlopen
try:
    for key, answer in (("s3cret/K+=&x", None), ("s3cret/K+=&x", "enc"), ("ab\ns3cret", "real")):
        FX.API_KEY = key
        if answer != "real":
            said = key if answer is None else __import__("urllib.parse").parse.quote_plus(key)
            _ur.urlopen = lambda req, timeout=0, said=said: _io2.BytesIO(json.dumps({"error": {"message": "Invalid API key: " + said}}).encode())
        else:
            _ur.urlopen = lambda req, timeout=0: (_ for _ in ()).throw(ValueError(f"Invalid header value {req.get_header('X-api-key')}"))
        try:
            FX._fetch("getStandings?leagueId=x")
            msg = "(no error)"
        except Exception as e:
            msg = str(e)
        ok("s3cret" not in msg and "***" in msg, f"an error that quotes the key is logged without it ({msg})")
finally:
    FX.API_KEY, _ur.urlopen = _k, _open

# HTTP 429: no request until Retry-After has passed (5 minutes to an hour), and nothing sleeps
_open, _calls, _time = _ur.urlopen, [], FX.time.time
_now = [1_000_000.0]


def _busy(after):
    def f(req, timeout=0):
        _calls.append(1)
        raise FX.urllib.error.HTTPError(req.full_url, 429, "Too Many Requests", {"Retry-After": after} if after else {}, None)
    return f


def _try():
    try:
        return FX._fetch("getStandings?leagueId=x")
    except Exception as e:
        return str(e)


try:
    FX.time.time = lambda: _now[0]
    for after, wait in (("900", 900), ("5", 300), (None, 300), ("soon", 300), ("999999", 3600), ("Mon, 12 Jan 1970 14:06:40 GMT", 1200)):
        FX._pause["until"], _ur.urlopen = 0.0, _busy(after)
        _calls.clear()
        first, _now[0] = _try(), _now[0] + wait - 1
        held = _try()
        ok(len(_calls) == 1 and "429" in first and "429" in held, f"429, Retry-After {after}: no request for {wait} s ({len(_calls)} sent; {held})")
        _ur.urlopen, _now[0] = (lambda req, timeout=0: _io2.BytesIO(b"[1]")), _now[0] + 1
        ok(_try() == [1], f"429, Retry-After {after}: asked again after {wait} s")
        _now[0] = 1_000_000.0
finally:
    FX.time.time, _ur.urlopen, FX._pause["until"] = _time, _open, 0.0

# _ask() (the nightly's rosters): a time-out, a server error or a web page is asked again; a refusal and any 4xx is not
_sl, FX.time.sleep = FX.time.sleep, lambda s: None
try:
    http = lambda c: FX.urllib.error.HTTPError("u", c, "x", {}, None)
    for what, first, want in (("a time-out", TimeoutError("timed out"), 2), ("HTTP 500", http(500), 2), ("a web page", b"<html>", 2), ("cut short", b'{"a":', 2),
                              ("HTTP 401", http(401), 1), ("HTTP 429", http(429), 1), ("a refusal", b'{"error":{"message":"no key"}}', 1)):
        sent = []

        def _once(req, timeout=0, first=first, sent=sent):
            sent.append(1)
            x = first if len(sent) == 1 else b"[1]"
            if isinstance(x, Exception):
                raise x
            return _io2.BytesIO(x)
        FX._pause["until"], _ur.urlopen = 0.0, _once
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                got = FX._ask("getStandings?leagueId=x")
        except Exception:
            got = None
        ok(len(sent) == want and (got == [1]) == (want == 2), f"the nightly's Fantrax read, {what} first: {want} request(s) ({len(sent)} sent, {got})")
finally:
    FX.time.sleep, _ur.urlopen, FX._pause["until"] = _sl, _open, 0.0

# cached() (player ids, ADP) asks through the same door: the pause holds for it too, and it never keeps a refusal
_cache, _off, _sleep = FX.API.CACHE, FX.API.OFFLINE, FX.time.sleep
_naps = []
with tempfile.TemporaryDirectory() as tmp:
    import contextlib as _cl  # noqa: E402
    ask = lambda **k: FX.cached("getAdp?sport=NHL", "fx_t", **k)
    path = os.path.join(tmp, "fx_t.json")
    send = lambda body: (lambda req, timeout=0: _calls.append(1) or _io2.BytesIO(json.dumps(body).encode()))
    try:
        FX.API.CACHE, FX.API.OFFLINE, FX.time.sleep, FX._pause["until"] = tmp, False, _naps.append, 0.0
        with _cl.redirect_stdout(_io2.StringIO()) as said:
            _calls.clear(); _ur.urlopen = send(KEYMSG)
            ok(ask() is None and len(_calls) == 1 and not os.path.exists(path), "cached: a refusal is not returned, kept or asked again")
            _calls.clear(); _ur.urlopen = _busy("900")
            ok(ask() is None and len(_calls) == 1 and not _naps and FX._pause["until"] > FX.time.time() + 800, f"cached: an HTTP 429 starts the pause, with no retry ({len(_calls)} sent)")
            _ur.urlopen = send([{"id": "a1", "ADP": 3}])
            ok(ask() is None and len(_calls) == 1, "cached: no request while the pause lasts")
            ok("429" in _try(), "... and the pause is the one every other Fantrax request keeps to")
            FX._pause["until"] = 0.0
            ok(ask() == [{"id": "a1", "ADP": 3}] and json.load(open(path)) == [{"id": "a1", "ADP": 3}] and len(_calls) == 2, "cached: a real answer comes back and is kept")
            ok(ask() == [{"id": "a1", "ADP": 3}] and len(_calls) == 2, "cached: asked once a day")
            _t = FX.time.time() - 3 * 86400
            os.utime(path, (_t, _t))
            FX._pause["until"] = FX.time.time() + 600
            ok(ask() == [{"id": "a1", "ADP": 3}] and len(_calls) == 2, "cached: an old answer goes on through a pause")
            FX._pause["until"] = 0.0
            _ur.urlopen = send(KEYMSG)
            ok(ask() == [{"id": "a1", "ADP": 3}] and json.load(open(path)) == [{"id": "a1", "ADP": 3}], "cached: a refusal doesn't replace the last good answer")
            _calls.clear()
            _ur.urlopen = lambda req, timeout=0: _calls.append(1) or (_ for _ in ()).throw(OSError("down"))
            ok(ask() == [{"id": "a1", "ADP": 3}] and len(_calls) == 3 and len(_naps) == 2, f"cached: a network error is tried three times, then the last good answer ({len(_calls)})")
            open(path, "w").write(json.dumps(KEYMSG))
            FX.API.OFFLINE = True
            ok(ask() is None and len(_calls) == 3, "cached: offline sends nothing, and a refusal on file is no answer")
        ok("429" in said.getvalue() and "getAdp failed" in said.getvalue(), "cached: a failure is in the log")
    finally:
        FX.API.CACHE, FX.API.OFFLINE, FX.time.sleep, _ur.urlopen, FX._pause["until"] = _cache, _off, _sleep, _open, 0.0

# a roster answer that leaves a team out is a failed sync, not a team full of drops
_tm = {f"t{i}": {"name": f"T{i}"} for i in range(14)}
_ro = {t: {"rosterItems": [{"id": f"{t}-{k}", "status": "ACTIVE"} for k in range(40)]} for t in _tm}
ok(FX.missing_teams(_ro, _tm) == [] and FX.missing_teams({t: r for t, r in _ro.items() if t != "t3"}, _tm) == ["t3"]
   and FX.missing_teams(dict(_ro, t5={"rosterItems": []}), _tm) == ["t5"], "missing_teams: a team left out or sent empty")
_f = FX._fetch
try:
    FX._fetch = lambda ep: ({"teamInfo": _tm, "rosterPeriods": []} if ep.startswith("getLeagueInfo") else
                            {"period": 13, "rosters": {t: r for t, r in _ro.items() if t != "t3"}} if ep.startswith("getTeamRosters") else {} if "Picks" in ep else [])
    try:
        FX.fetch_snapshot()
        got = "a snapshot"
    except FX.FantraxRefused as e:
        got = str(e)
    ok("without 1 of 14 teams" in got, f"fetch_snapshot: 13 of 14 teams is refused, so sync keeps the last good one ({got})")
finally:
    FX._fetch = _f

# the period asked for is the period answered (the live job checks the same). First, which period is right when: over
# the whole season as the last snapshot on file has it, the next lock's period is the one after the week being played
_saved = FX._load(FX.SNAP, None) or {"periods": []}   # (a new season's folder has none until its first sync)
_per = [{"number": p["n"], "startDate": p["start"], "endDate": p["end"]} for p in _saved["periods"]]
_sec = dt.timedelta(seconds=1)
for k, p in enumerate(_per):
    at = FX._ts(p["startDate"])
    before, after = ((FX.next_lock_period(_per, x), FX.current_period(_per, x)) for x in (at - _sec, at))
    nxt = _per[k + 1]["number"] if k + 1 < len(_per) else p["number"]   # the last week: nothing left to lock
    ok(before == (p["number"], _per[k - 1]["number"] if k else None) and after == (nxt, p["number"]),
       f"periods: a second before period {p['number']} locks its lineups are still open, at the lock the next one's are ({before}, {after})")


def _on_file(at):
    nxt, cur = FX.next_lock_period(_per, at), FX.current_period(_per, at)
    return nxt, None if cur == nxt else cur   # the last week's rosters are asked for once


if _per:
    _at = FX._ts(_saved["fetched"].replace("+00:00", "+0000"))
    _have = tuple(None if x is None else int(x) for x in (_saved.get("period"), (_saved.get("current") or {}).get("period")))
    ok(_have in (_on_file(_at), _on_file(_at - dt.timedelta(minutes=5))),   # (a lock can pass while the snapshot is read)
       f"the snapshot on file is for the weeks it was read in: the next lock's rosters and the locked week's lineups ({_have}, not {_on_file(_at)})")
ok([FX.other_period(a, k) for a, k in (({"period": 14}, 14), ({"period": "14"}, 14), ({"period": 13}, 14), ({}, 14), (None, 14), ({"period": 3}, None))]
   == [None, None, 13, None, None, None], "other_period: only an answer that names another period than the one asked for")


def _league(starts, says=lambda asked: asked):
    """A made-up Fantrax whose periods start `starts` days from now; says(asked) = the period its roster answers name."""
    now = dt.datetime.now(dt.timezone.utc)
    per = [{"number": k + 1, "startDate": (now + dt.timedelta(days=d)).strftime("%Y-%m-%dT%H:%M:%S.0+0000"),
            "endDate": (now + dt.timedelta(days=d + 7)).strftime("%Y-%m-%dT%H:%M:%S.0+0000")} for k, d in enumerate(starts)]
    asked = []

    def f(ep):
        if ep.startswith("getLeagueInfo"):
            return {"teamInfo": _tm, "rosterPeriods": per}
        if ep.startswith("getTeamRosters"):
            k = int(ep.split("period=")[1]) if "period=" in ep else None
            asked.append(k)
            return {key: v for key, v in {"period": says(k), "rosters": _ro}.items() if v is not None}
        return {} if "Picks" in ep else []
    return f, asked


_f, _cd, _sn, _mv0, _ns, _wk, _off = FX._fetch, FX.cached, FX.SNAP, FX.MOVES, FX.newer_season, FX.WEEKS, FX.API.OFFLINE
FX.cached = lambda ep, key, max_age_days=1: {}
FX.newer_season = lambda fetch=None: None
FX.API.OFFLINE = False


def _snap(starts, says=lambda asked: asked):
    FX._fetch, asked = _league(starts, says)
    with contextlib.redirect_stdout(io.StringIO()) as said:
        try:
            r = FX.fetch_snapshot()
        except FX.FantraxRefused as e:
            r = str(e)
    return r, asked, said.getvalue()


try:
    SEASON = (-10, -3, 4, 11)
    r, asked, _ = _snap(SEASON)
    ok(asked == [3, 2] and r["period"] == 3 and r["current"]["period"] == 2 and len(r["current"]["active"]) == 14, f"mid-season: next week's rosters and this week's locked lineups ({asked})")
    r, asked, _ = _snap(SEASON, lambda k: str(k))
    ok(r["period"] == "3" and r["current"]["period"] == 2, "... also when the answer names the period as text")
    r, asked, _ = _snap(SEASON, lambda k: None)
    ok(len(r["rosters"]) == 14 * 40 and r["current"]["period"] == 2, "an answer that names no period is used")
    r, asked, _ = _snap((3, 10))
    ok(asked == [1] and r["period"] == 1 and r["current"] is None, "before the season: period 1's rosters, no week being played")
    r, asked, _ = _snap((-20, -10))
    ok(asked == [2] and r["period"] == 2 and r["current"] is None, "after the season: the last week's rosters, asked once, and no week being played")
    r, asked, _ = _snap((-10, -3))
    ok(asked == [2] and r["period"] == 2 and r["current"]["period"] == 2 and len(r["current"]["active"]) == 14, f"the season's last week: its rosters are asked for once and are the lineups being played ({asked})")
    r, asked, _ = _snap((), lambda k: 1)
    ok(asked == [None] and r["period"] == 1, "a league with no periods yet (just renewed): whatever period Fantrax sends")
    r, asked, _ = _snap(SEASON, lambda k: 2)
    ok(r == "asked for period 3's rosters, Fantrax sent period 2's", f"this week's rosters instead of next week's: refused ({r})")
    with tempfile.TemporaryDirectory() as tmp:
        FX.SNAP, FX.MOVES, FX.WEEKS = (os.path.join(tmp, f) for f in ("snap.json", "moves.json", "weeks.json"))
        r, asked, said = _snap(SEASON, lambda k: 3)
        ok(r["period"] == 3 and len(r["rosters"]) == 14 * 40 and r["current"] is None and "keeping the last ones" in said, "only the locked lineups are for another week: the good rosters are used, without them")
        last = {"fetched": "2026-12-15T12:32:56+00:00", "current": {"period": 1, "active": {"A": ["x"]}}, "rosters": {}, "teams": {}}
        json.dump(last, open(FX.SNAP, "w")); json.dump([], open(FX.MOVES, "w"))
        r, asked, said = _snap(SEASON, lambda k: 3)
        ok(r["current"] == last["current"], "... with the last lineups on file, under their own period")
        FX._fetch = _league(SEASON, lambda k: 2)[0]
        said = []
        r, mv = FX.sync(log=said.append)
        ok(r == last and mv == [] and json.load(open(FX.SNAP)) == last and "using snapshot from 2026-12-15" in said[0], f"sync: another week's rosters leave the last good snapshot and the moves alone ({said})")
finally:
    FX._fetch, FX.cached, FX.SNAP, FX.MOVES, FX.newer_season, FX.WEEKS, FX.API.OFFLINE = _f, _cd, _sn, _mv0, _ns, _wk, _off

# ---- a team drops a player on an auction deal and picks him up again as a free agent: the old deal's dead cap stays and
# its years don't come back; a drop the commissioner undoes leaves neither
_row = {"name": "Test Player", "gm": BD.CFG["teams"][0]["name"], "ct": "BID", "pos": "D", "signed": 2025, "yrs": [6.6, 6.6, 6.6, "UFA | BID", None, None, None]}
_gm, _other = BD.CFG["teams"][0]["code"], BD.CFG["teams"][1]["code"]
_drop = [{"d": f"{BD._y0}-11-21", "id": "zz1", "type": "drop", "from": _gm, "ct": "BID", "sal": 6600000}]
_raw, BD.RAW = BD.RAW, tempfile.mkdtemp()   # no commissioner's file, so nothing else counts
try:
    open_file = os.path.join(BD.RAW, "league"); os.makedirs(open_file)
    open(os.path.join(open_file, "cap_penalties.csv"), "w").write("team,player\n")
    for who, gm, ct, sal, dead, deal in (("dropped", None, "BID", 6600000, 3.3, True), ("picked up again by the same team", _gm, "FA", 1000000, 3.3, False),
                                         ("picked up by another team", _other, "FA", 1000000, 3.3, False), ("back on his deal", _gm, "BID", 6600000, 0, True),
                                         ("traded with his deal", _other, "BID", 6600000, 0, True)):
        pl = {"n": "Test Player", "gm": gm, "ct": ct, "sal": sal, "pos": "D"}
        ok(BD.same_deal(pl, dict(_row, gm=_gm)) == deal, f"contract sheet: a player {who} is {'' if deal else 'not '}on the old deal")
        for log_, sheet_ in ((_drop, [_row]), ([], [_row]), (_drop, [])):
            if log_ and who.startswith("traded"):   # never dropped
                continue
            pl["c"] = {"y": _row["yrs"] if deal else [1, "UFA | BID", None, None, None, None, None]}
            pen = BD.cap_penalties({"*zz1*": pl}, sheet_, log_)
            want = [dead] * 3 if sheet_ else [dead] + [dead if deal else 0] * 2   # off the sheet, a new contract hides the old years
            ok([x["amt"][:3] for x in pen] == ([want] if dead else []), f"dead cap: {who} ({'sheet' if sheet_ else 'log only'}): {[x['amt'][:3] for x in pen]}")
finally:
    BD.RAW = _raw

# ---- the graduation rule: where a prospect was when he passed the career-games line, and since
_slots = {}
_snap = lambda when, slot, gm="A", ct="MNR": {"fetched": when + "T05:00:00+00:00", "rosters": {"p1": {"gm": gm, "slot": slot, "ct": ct}}}  # noqa: E731
ok(FX.note_slots(_snap("2026-10-01", "M"), _slots) and not FX.note_slots(_snap("2026-10-02", "M"), _slots), "slots: a new entry only when something changed")
ok(FX.note_slots(_snap("2026-10-09", "A"), _slots) and FX.note_slots(_snap("2026-10-20", "A", "B"), _slots) and [e[1:] for e in _slots["p1"]] == [["A", "M"], ["A", "A"], ["B", "A"]], "slots: a call-up and a trade are both kept")
ok(not FX.note_slots(_snap("2026-10-21", "A", ct="FA"), _slots), "slots: only MNR players")
_gl, _tmp = BD.GL_DIR, tempfile.mkdtemp()
try:
    BD.GL_DIR = _tmp
    for d in ("2026-10-05", "2026-10-07", "2026-10-10", "2026-10-12"):
        open(os.path.join(_tmp, d + ".json"), "w").write('{"s": {"99": ["TOR"]}, "g": {}}')
    _e = lambda *x: [[d + "T05:00:00+00:00", "A", s] for d, s in x]  # noqa: E731
    for say, cgp, ytd, log_, want in (
            ("up when he graduated, still up", 85, 4, _e(("2026-10-01", "A")), ["2026-10-10", "A", 1, None]),
            ("up when he graduated, sent down since", 85, 4, _e(("2026-10-01", "A"), ("2026-10-11", "M")), ["2026-10-10", "A", 1, "2026-10-11"]),
            ("sent down the day before he graduated", 85, 4, _e(("2026-10-01", "A"), ("2026-10-09", "M")), ["2026-10-10", "M", 0, None]),
            ("in the minors all along", 85, 4, _e(("2026-10-01", "M")), ["2026-10-10", "M", 0, None]),
            ("promoted after graduating, then sent back", 85, 4, _e(("2026-10-01", "M"), ("2026-10-13", "R"), ("2026-10-20", "M")), ["2026-10-10", "M", 1, "2026-10-20"]),
            ("on IR and back up", 85, 4, _e(("2026-10-01", "A"), ("2026-10-12", "IR"), ("2026-10-20", "A")), ["2026-10-10", "A", 1, None]),
            ("IR and then the minors", 85, 4, _e(("2026-10-01", "A"), ("2026-10-12", "IR"), ("2026-10-20", "M")), ["2026-10-10", "A", 1, "2026-10-20"]),
            ("graduated last night, before the logs", 84, 5, _e(("2026-10-01", "R")), ["2026-10-14", "R", 1, None]),
            ("over the line before the season", 90, 4, _e(("2026-09-26", "A"), ("2026-10-02", "M")), [None, "A", 1, "2026-10-02"])):
        got = BD.graduates({"*p1*": {"n": "P", "gm": "A", "ct": "MNR", "pos": "F", "nhl": 99, "cgp": cgp, "ytd": [ytd], "fs": "A"}}, {"p1": log_}, "2026-10-14")
        ok(got == {"*p1*": want}, f"graduates: {say}: {got}")
    ok(BD.graduates({"*p1*": {"n": "P", "gm": "A", "ct": "MNR", "pos": "F", "nhl": 99, "cgp": 83, "ytd": [4]}}, {}, "2026-10-14") == {}, "graduates: one game short is not a graduate")
    ok(list(BD.graduates({"*p1*": {"n": "P", "gm": "A", "ct": "MNR", "pos": "G", "nhl": 99, "cgp": 42, "ytd": [4]}}, {}, "2026-10-14")) == ["*p1*"], "graduates: a goalie at 42")
finally:
    BD.GL_DIR = _gl

# ---- a whole Fantrax answer turned into HQ's snapshot, every field written out by hand
U2 = lambda d, h=0: (_t0 + dt.timedelta(days=d, hours=h)).strftime("%Y-%m-%dT%H:%M:%S.0+0000")   # noqa: E731
_t0 = dt.datetime.now(dt.timezone.utc)
_info = {"leagueName": "L", "seasonYear": 2026, "startDate": "s", "endDate": "e", "playoffs": {"x": 1}, "rosterInfo": {"y": 2},
         "teamInfo": {"t1": {"name": "One", "division": "East"}, "t2": {"name": "Two", "division": "West"}, "t3": {"name": "Three"}},
         "rosterPeriods": [{"number": 1, "startDate": U2(-3), "endDate": U2(4)}, {"number": 2, "startDate": U2(4), "endDate": U2(11)}],
         "matchups": [{"matchupList": [{"away": {"id": "t1", "shortName": "ONE"}, "home": {"id": "t2", "shortName": "TWO"}}, {"away": {"id": "t3"}}]}],   # t3 has no short name: its id stands in
         "playerInfo": {"a": {"eligiblePos": "D,F", "status": "T"}, "b": {"eligiblePos": "F", "status": "WW"}, "c": {"status": "FA"}, "0": {"eligiblePos": "G", "status": "WW"}}}
_it = lambda i, st, sal=None, ct=None, pos="F": {"id": i, "status": st, "salary": sal, "contract": {"name": ct} if ct else None, "position": pos}   # noqa: E731
_next = {"period": 2, "rosters": {"t1": {"salaryCap": 105500000.4, "rosterItems": [_it("a", "ACTIVE", 1500000.0, "ELC1", "D"), _it("b", "RESERVE", "2500000", "BID")]},
                                  "t2": {"salaryCap": 102500000, "rosterItems": [_it("c", "MINORS", 0, "MNR"), _it("d", "INJURED_RESERVE", None, None, "G")]}, "t3": {"rosterItems": [_it("e", "TAXI", 1000000.6, "FA")]}}}
_now2 = {"period": 1, "rosters": {"t1": {"rosterItems": [_it("b", "ACTIVE"), _it("a", "ACTIVE"), _it("z", "RESERVE")]}, "t2": {"rosterItems": [_it("c", "MINORS")]}, "t3": {"rosterItems": [_it("e", "ACTIVE")]}}}
_pick = lambda y, r, o, c: {"year": y, "round": r, "originalOwnerTeamId": o, "currentOwnerTeamId": c}   # noqa: E731
_ans = {"getLeagueInfo": _info, "getDraftPicks": {"futureDraftPicks": [_pick(2028, 1, "t1", "t1"), _pick(2027, 2, "t2", "t3"), _pick(2027, 1, "t2", "t1"), _pick(2027, 1, "t1", "t1")]},
        "getStandings": [{"teamId": "t2", "rank": 1, "points": "100-60-5", "gamesBack": 0, "winPercentage": 0.62}, {"teamId": "t1", "rank": 2, "points": "60-100", "gamesBack": 40, "winPercentage": 0.38}, {"teamId": "t3", "rank": 3}]}
_f, _cd, _key = FX._fetch, FX.cached, FX.API_KEY
try:
    FX._fetch = lambda ep: (_next if ep.endswith("&period=2") else _now2 if ep.endswith("&period=1") else "asked for nothing known: " + ep) if ep.startswith("getTeamRosters") else _ans[ep.split("?")[0]]
    FX.cached, FX.API_KEY = (lambda ep, key, max_age_days=1: {"a": {"name": "Aa", "team": "TOR", "position": "D"}, "zz": {"name": "nobody's"}}), "k"
    S = FX.fetch_snapshot()
finally:
    FX._fetch, FX.cached, FX.API_KEY = _f, _cd, _key
_ros = lambda gm, ct, sal, slot, pos="F": {"gm": gm, "ct": ct, "sal": sal, "slot": slot, "pos": pos}   # noqa: E731
for part, want in {"period": 2, "current": {"period": 1, "active": {"ONE": ["a", "b"], "TWO": [], "t3": ["e"]}}, "keyed": True,
                   "league": {"id": FX.LEAGUE_ID, "name": "L", "url": FX.LEAGUE_URL, "season": 2026, "start": "s", "end": "e", "playoffs": {"x": 1}, "roster": {"y": 2}},
                   "teams": {"t1": {"code": "ONE", "name": "One", "div": "East"}, "t2": {"code": "TWO", "name": "Two", "div": "West"}, "t3": {"code": None, "name": "Three", "div": None}},
                   "periods": [{"n": 1, "start": U2(-3), "end": U2(4)}, {"n": 2, "start": U2(4), "end": U2(11)}],
                   "rosters": {"a": _ros("ONE", "ELC1", 1500000, "A", "D"), "b": _ros("ONE", "BID", 2500000, "R"), "c": _ros("TWO", "MNR", 0, "M"), "d": _ros("TWO", "", 0, "IR", "G"), "e": _ros("t3", "FA", 1000001, "TAXI")},
                   "names": {"a": {"n": "Aa", "t": "TOR", "pos": "D"}}, "elig": {"a": "D,F"}, "waivers": ["0", "b"], "caps": {"ONE": 105500000, "TWO": 102500000},
                   "picks": [{"year": 2027, "round": 1, "orig": "ONE", "owner": "ONE"}, {"year": 2027, "round": 1, "orig": "TWO", "owner": "ONE"}, {"year": 2027, "round": 2, "orig": "TWO", "owner": "t3"}, {"year": 2028, "round": 1, "orig": "ONE", "owner": "ONE"}],
                   "standings": [{"t": "TWO", "rank": 1, "W": 100, "L": 60, "T": 5, "gb": 0, "pct": 0.62}, {"t": "ONE", "rank": 2, "W": 60, "L": 100, "T": 0, "gb": 40, "pct": 0.38}, {"t": "t3", "rank": 3, "W": 0, "L": 0, "T": 0, "gb": None, "pct": None}]}.items():
    ok(S.get(part) == want, f"snapshot by hand, {part}: {S.get(part)}")
ok(abs((dt.datetime.fromisoformat(S["fetched"]) - _t0).total_seconds()) < 60 and set(S) == {"fetched", "period", "current", "keyed", "league", "teams", "periods", "rosters", "names", "elig", "waivers", "caps", "picks", "standings"},
   f"snapshot by hand: when it was read, and nothing else in it ({sorted(S)})")

# ---- what changed between two snapshots, by hand: who came, went, moved, got a new contract, and which picks changed hands
_old = {"rosters": {"a": _ros("ONE", "BID", 5, "A"), "b": _ros("ONE", "BID", 5, "A"), "c": _ros("ONE", "BID", 5, "A"), "d": _ros("ONE", "MNR", 0, "M"), "e": _ros("TWO", "BID", 5, "A"), "f": _ros("TWO", "BID", 5, "A")},
        "picks": [{"year": 2027, "round": 1, "orig": "ONE", "owner": "ONE"}, {"year": 2027, "round": 2, "orig": "ONE", "owner": "TWO"}], "names": {"a": {"n": "Aa"}, "b": {"n": "Bb"}}}
_new = {"rosters": {"b": _ros("TWO", "FA", 7, "A"), "c": _ros("ONE", "BID", 5, "IR"), "d": _ros("ONE", "ELC1", 0, "A"), "e": _ros("TWO", "BID", 6, "A"), "f": _ros("TWO", "RFA1", 5, "A"), "g": _ros("TWO", "FA", 1, "R")},
        "picks": [{"year": 2027, "round": 1, "orig": "ONE", "owner": "TWO"}, {"year": 2027, "round": 2, "orig": "ONE", "owner": "TWO"}, {"year": 2028, "round": 1, "orig": "ONE", "owner": "TWO"}], "names": {}}
_want = [{"d": "D", "id": "a", "type": "drop", "from": "ONE", "ct": "BID", "sal": 5}, {"d": "D", "id": "b", "type": "move", "from": "ONE", "to": "TWO", "ct": "FA", "sal": 7},
         {"d": "D", "id": "d", "type": "contract", "to": "ONE", "ct": "ELC1", "sal": 0, "was": ["MNR", 0]}, {"d": "D", "id": "e", "type": "contract", "to": "TWO", "ct": "BID", "sal": 6, "was": ["BID", 5]},
         {"d": "D", "id": "f", "type": "contract", "to": "TWO", "ct": "RFA1", "sal": 5, "was": ["BID", 5]}, {"d": "D", "id": "g", "type": "add", "to": "TWO", "ct": "FA", "sal": 1},
         {"d": "D", "id": "pick-2027-1-ONE", "type": "pick", "year": 2027, "round": 1, "orig": "ONE", "from": "ONE", "to": "TWO"}]
_got = FX.diff_moves(_old, _new, "D")
ok(_got == _want, f"changes by hand: a slot change isn't one, nor a new season's picks ({[x for x in _got if x not in _want]}, missing {[x for x in _want if x not in _got]})")
ok([x["type"] for x in FX.diff_moves(None, _new, "D")] == ["add"] * 6, "changes by hand: the very first snapshot")
ok(FX.diff_moves(dict(_old, caps={"ONE": 5}), dict(_old, caps={}), "D") == [], "changes by hand: an answer without the teams' caps isn't a trade of all of them")

# ---- the nightly sync by hand, all its files in a folder of their own
_names = ("SNAP", "MOVES", "WEEKS", "SLOTS", "MATCHUPS", "MATCHUPS_UNREAD", "DIR", "fetch_snapshot", "newer_season", "fetch_league_server", "LEAGUE_SERVER", "_fetch")
_was, _off, _y = {k: getattr(FX, k) for k in _names}, FX.API.OFFLINE, int(str(FX._CFG["season"])[:4])


def _whole(when, season=_y, **k):
    """A whole made-up league: 600 players, two teams, one week of standings."""
    r = {"fetched": when, "rosters": {f"p{i}": _ros("AB"[i % 2], "BID", 1, "A") for i in range(600)}, "teams": {"t1": {"code": "A"}, "t2": {"code": "B"}}, "names": {}, "caps": {"A": 5, "B": 5, "C": 5, "D": 5}, "periods": [1], "period": 1, "current": None,
         "league": {"id": "x", "season": season}, "picks": [{"year": 2027, "round": 1, "orig": "A", "owner": "A"}], "standings": [{"t": "A", "W": 9, "L": 6, "T": 0}, {"t": "B", "W": 6, "L": 9, "T": 0}]}
    r["rosters"].update(k.pop("ros", {}))
    return dict(r, **k)


with tempfile.TemporaryDirectory() as tmp:
    try:
        FX.API.OFFLINE, FX.newer_season, FX.LEAGUE_SERVER = False, lambda fetch=None: None, ""
        FX.DIR = os.path.join(tmp, "new")   # (a new season's folder doesn't exist yet)
        for k, f in (("SNAP", "s.json"), ("MOVES", "m.json"), ("WEEKS", "w.json"), ("SLOTS", "sl.json"), ("MATCHUPS", "mw.json"), ("MATCHUPS_UNREAD", "mu.json")):
            setattr(FX, k, os.path.join(FX.DIR, f))
        FX._fetch = lambda ep: (_ for _ in ()).throw(AssertionError("asked for " + ep))
        file = lambda k: json.load(open(getattr(FX, k)))   # noqa: E731
        said = []
        first = _whole("2026-10-06T08:00:00+00:00", ros={"p1": _ros("B", "MNR", 0, "M")}, names={"p2": {"n": "Two"}, "p4": {"n": "Four"}})
        FX.fetch_snapshot = lambda: json.loads(json.dumps(first))
        r, mv = FX.sync(log=said.append)
        ok(r == first and mv == [] and file("SNAP") == first and file("MOVES") == [] and file("WEEKS") == {"1": {"at": first["fetched"], "st": {"A": [9, 6, 0], "B": [6, 9, 0]}}}
           and file("SLOTS") == {"p1": [[first["fetched"], "B", "M"]]}, "sync by hand: the first night, a new folder: the league, no changes, week 1's standings, where the prospect is")
        second = _whole("2026-10-07T08:00:00+00:00", names={"p4": {"n": "Four"}}, caps={"A": 3, "B": 7, "C": 5, "D": 5}, picks=[{"year": 2027, "round": 1, "orig": "A", "owner": "B"}],
                        ros={"p1": _ros("B", "MNR", 0, "A"), "p4": _ros("B", "BID", 1, "A")})
        del second["rosters"]["p2"]
        FX.fetch_snapshot = lambda: json.loads(json.dumps(second))
        r, mv = FX.sync(log=said.append)
        w = {"d": "2026-10-07", "prev": first["fetched"], "seen": second["fetched"]}
        ok(mv == [dict(w, id="p2", type="drop", ct="BID", sal=1, n="Two", **{"from": "A"}), dict(w, id="p4", type="move", to="B", ct="BID", sal=1, **{"from": "A"}),
                  dict(w, id="pick-2027-1-A", type="pick", year=2027, round=1, orig="A", to="B", **{"from": "A"}), dict(w, id="cap-2026-10-07-A-B", type="cap", to="B", amt=2, **{"from": "A"})] and file("MOVES") == mv,
           f"sync by hand: a drop (with his name, he is gone from Fantrax's list), a trade, its pick and its cap space, each between the two nights ({mv})")
        ok(file("SLOTS")["p1"][1:] == [[second["fetched"], "B", "A"]] and file("SNAP") == second, "sync by hand: the prospect called up")
        # offline, or Fantrax down: the league and the log as they are on file
        ok(FX.sync(offline=True, log=said.append) == (second, mv), "sync by hand: offline")
        # renewed for next season while HQ is still on this one: rosters from the new league, this season's calendar kept
        ahead = _whole("2026-10-08T08:00:00+00:00", season=_y + 1, caps={"A": 9, "B": 9}, periods=[9], ros=second["rosters"], names={}, picks=second["picks"])
        del ahead["rosters"]["p2"]
        FX.fetch_snapshot = lambda: json.loads(json.dumps(ahead))
        r, mv2 = FX.sync(log=said.append)
        ok(r["ahead"] == {"year": _y + 1, "id": "x", "caps": {"A": 9, "B": 9}} and r["periods"] == [1] and r["caps"] == second["caps"] and mv2 == mv, f"sync by hand: the renewed league doesn't change this season ({r.get('ahead')}, {mv2[len(mv):]})")
        FX.newer_season = lambda fetch=None: {"year": _y + 1, "leagueId": "new"}
        FX.fetch_snapshot = lambda: json.loads(json.dumps(dict(second, fetched="2026-10-09T08:00:00+00:00")))
        ok(FX.sync(log=said.append)[0].get("newer") == {"year": _y + 1, "leagueId": "new"} and "newer" in file("SNAP") and any("league id new" in x for x in said), "sync by hand: a newer season is noted for the commissioner")
        # just under and just at a whole league
        few = {k: v for k, v in list(second["rosters"].items())[:FX.MIN_ROSTERED - 1]}
        FX.fetch_snapshot = lambda: json.loads(json.dumps(dict(second, rosters=few)))
        ok(len(FX.sync(log=said.append)[0]["rosters"]) == 599, "sync by hand: 99 players aren't a league")
        # the league on the app's own server: read from there, and Fantrax isn't asked for anything
        FX.LEAGUE_SERVER, FX.fetch_snapshot = "https://league.example.com", lambda: (_ for _ in ()).throw(AssertionError("Fantrax asked"))
        FX.newer_season = lambda fetch=None: (_ for _ in ()).throw(AssertionError("Fantrax asked"))
        FX.fetch_league_server = lambda: _whole("2026-10-10T08:00:00+00:00", season=_y + 1, standings=[{"t": "A", "W": 18, "L": 12, "T": 0}, {"t": "B", "W": 12, "L": 18, "T": 0}])
        os.remove(FX.WEEKS)
        r, _mv3 = FX.sync(log=said.append)
        ok(r["fetched"] == "2026-10-10T08:00:00+00:00" and "ahead" not in r and "newer" not in r and not os.path.exists(FX.MATCHUPS) and any(x.startswith("League server: synced 600") for x in said), f"sync by hand: from the league server ({said[-1]})")
    finally:
        for k, v in _was.items():
            setattr(FX, k, v)
        FX.API.OFFLINE = _off

# ---- the league server's lineups for a week that locked after the build: read once more, at most every ten minutes
_was, _off, _time = (FX.LEAGUE_SERVER, FX.fetch_league_server, dict(FX._FEED)), FX.API.OFFLINE, FX.time.time
try:
    _clock, _read = [5_000_000.0], []
    FX.API.OFFLINE, FX.LEAGUE_SERVER, FX.time.time = False, "https://league.example.com", lambda: _clock[0]
    FX._FEED.update(at=0.0, feed=None)
    FX.fetch_league_server = lambda: _read.append(1) or (feed() if len(_read) > 1 else (_ for _ in ()).throw(OSError("down")))
    with contextlib.redirect_stdout(io.StringIO()):
        a = FX.server_lineups(11, {"lineups": {}}); _clock[0] += 599; b = FX.server_lineups(11, None); _clock[0] += 2; c = FX.server_lineups(11, None)
    ok((a, b, len(_read)) == (None, None, 2) and c == {"A": [("p000", "F"), ("p002", "D")], "B": [("p001", "G")]}, f"server_lineups: a server that is down is asked again after ten minutes ({a}, {b}, {c}, {len(_read)} reads)")
    ok(FX.server_lineups(11, None) == c and len(_read) == 2, "... and the week's lineups are then kept")
    FX.API.OFFLINE = True
    ok(FX.server_lineups(12, None) is None and len(_read) == 2, "... offline it isn't asked")
finally:
    (FX.LEAGUE_SERVER, FX.fetch_league_server, _fd), FX.API.OFFLINE, FX.time.time = _was, _off, _time
    FX._FEED.update(_fd)
_open, _sent = _ur.urlopen, []
try:
    _ur.urlopen = lambda req, timeout=0: _sent.append(req.full_url) or _io2.BytesIO(json.dumps(feed()).encode())
    ok(len(FX.fetch_league_server("https://league.example.com/", KEY)["rosters"]) == 120 and _sent == ["https://league.example.com/api/feed"], f"fetch_league_server: an https address, with or without the last slash ({_sent})")
finally:
    _ur.urlopen = _open

# ---- small things a night can hang on
ok(len(FX.check_feed(feed(100))["rosters"]) == 100, "check_feed: a hundred players are a league")
try:
    FX.check_feed(feed(99)); ok(False, "check_feed: 99 aren't")
except ValueError:
    ok(True, "check_feed: 99 aren't")
_f, _mw = FX._fetch, (FX.MATCHUPS, FX.MATCHUPS_UNREAD)
with tempfile.TemporaryDirectory() as tmp:
    try:
        FX._fetch = lambda ep: NEW
        ok(FX.newer_season() == {"year": 2027, "leagueId": "newid2027"}, "newer_season: asks Fantrax itself")
        FX.MATCHUPS, FX.MATCHUPS_UNREAD = os.path.join(tmp, "mw.json"), os.path.join(tmp, "mu.json")
        FX._fetch = lambda ep: ["not", "scores"]
        ok(FX.fill_weeks(snap14, wk14, log=lambda *a: None) == {} and not os.path.exists(FX.MATCHUPS), "fill_weeks: an answer that isn't matchup scores at all files nothing")
    finally:
        FX._fetch, (FX.MATCHUPS, FX.MATCHUPS_UNREAD) = _f, _mw
ok(FX.refused({"error": {}}) and FX.refused({"error": {"message": ""}}), "refused: an error without a message is a refusal too, not an empty league")
ok(FX.week_scores({"1": {"at": "x", "st": {"A": [9, 6, 0], "B": [6, 9, 0]}}}) == {1: {"A": [9, 6, 0], "B": [6, 9, 0]}}, "week_scores: a week without a tie counts")
ok(FX.week_scores({"1": {"at": "x", "st": {"A": [15, 0, 0], "B": [0, 15, 0]}}}) == {1: {"A": [15, 0, 0], "B": [0, 15, 0]}}, "week_scores: and one won 15-0")
ok(FX.week_scores({"1": wk["1"], "2": {"at": "x", "st": {"A": [20, 9, 2], "B": [9, 20, 2]}}}) == {1: {"A": [10, 4, 1], "B": [4, 10, 1]}}, "week_scores: a change that isn't one week's 15 results is no score")
ok(sorted(FX.week_scores(st11)) == list(range(1, 12)) and FX.week_scores(st11)[10]["A"] == [8, 6, 1], "week_scores: weeks 9, 10 and 11 in their order, not the alphabet's")
nt = {"m": [{"away": side("t1", 9, 6, 0), "home": side("t2", 6, 9, 0)}]}
ok(FX.matchup_record(nt, cd, 2) == {"A": [9, 6, 0], "B": [6, 9, 0]}, "matchup_record: a matchup without a tie")
nt["m"].append({"away": side("t3", "?", 6, 0)})
ok(FX.matchup_record(nt, cd, 2) is None, "matchup_record: a side that can't be read -> None, not the others alone")
ok(FX.matchup_record({"m": [{"away": side("t1", 16, -1, 0), "home": side("t2", -1, 16, 0)}]}, cd, 2) is None, "matchup_record: 16 to -1 is no score")
ok(FX.gap_days("2026-12-15T12:00:00", "2026-12-17T00:00:00Z") == 1.5 and FX.gap_days("2026-12-15T12:00:00+00:00", "2026-12-15T12:00:00-05:00") == 5 / 24, "gap_days: with and without a time zone")
ok(FX.missing_teams(None, {"t1": {"code": "ONE"}, "t2": {}}) == ["ONE", "t2"] and FX.missing_teams({"t1": None}, {"t1": {"code": "ONE"}}) == ["ONE"], "missing_teams: by code, all of them when nothing came")
ok(FX.next_lock_period(_info["rosterPeriods"]) == 2 and FX.current_period(_info["rosterPeriods"]) == 1, "periods: by the clock")
ok(FX.cap_base({"A": 104, "B": 104, "C": 100, "D": 100, "E": 109}) == 104 and FX.cap_base({"A": 104, "B": 104, "C": 100, "D": 100, "E": 92}) == 100 and FX.cap_base({}) == 0, "league cap: two figures as common: the one nearer the average")
_sl, _pr, FX._pause["until"] = FX.time.sleep, _ur.urlopen, 0.0
try:
    _naps, _sent = [], []
    FX.time.sleep = _naps.append
    _ur.urlopen = lambda req, timeout=0: _sent.append(1) or (_io2.BytesIO(b"[1]") if len(_sent) == 3 else (_ for _ in ()).throw(TimeoutError("timed out")))
    with contextlib.redirect_stdout(io.StringIO()):
        ok(FX._ask("getStandings?leagueId=x") == [1] and _naps == [5, 10], f"the nightly's Fantrax read: two time-outs, five and ten seconds' wait, then the answer ({_naps})")
finally:
    FX.time.sleep, _ur.urlopen = _sl, _pr

print(f"{n - fails}/{n} checks passed")
sys.exit(1 if fails else 0)
