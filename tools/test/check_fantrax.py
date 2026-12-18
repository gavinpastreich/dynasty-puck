"""Assertions for the Fantrax sync's change detection (cap space changing hands, weekly scores). Exits non-zero on failure.
    python tools/test/check_fantrax.py
"""
import os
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
_get, _path = FX.API.get, FX.API._path
with tempfile.TemporaryDirectory() as tmp:
    FX.API._path = lambda k: os.path.join(tmp, k + ".json")
    open(FX.API._path("fx_x"), "w").write(json.dumps(KEYMSG))
    FX.API.get = lambda u, k, max_age_days=None: KEYMSG
    ok(FX.cached("getAdp?sport=NHL", "fx_x") is None and not os.path.exists(FX.API._path("fx_x")), "cached: a refusal is not returned or kept")
    FX.API.get = lambda u, k, max_age_days=None: [{"id": "a1", "ADP": 3}]
    ok(FX.cached("getAdp?sport=NHL", "fx_y") == [{"id": "a1", "ADP": 3}], "cached: a real answer comes back")
    FX.API.get, FX.API._path = _get, _path
    # sync() against a refusing or empty feed: the committed snapshot and moves stay as they were
    paths = (FX.SNAP, FX.MOVES, FX.WEEKS)
    FX.SNAP, FX.MOVES, FX.WEEKS = (os.path.join(tmp, f) for f in ("snap.json", "moves.json", "weeks.json"))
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
    FX.SNAP, FX.MOVES, FX.WEEKS = paths

# the deadline's night: the extra refresh starts only from the run that lands less than 75 minutes before the deadline
import datetime as dt  # noqa: E402
import deadline_eve as DE  # noqa: E402
U = lambda s: dt.datetime.fromisoformat(s)
for cfg_dl, runs in (("2027-01-29T23:59:00-05:00", ("2027-01-30T03:17:00+00:00", "2027-01-30T04:17:00+00:00")),   # EST
                     ("2027-03-12T23:59:00-04:00", ("2027-03-13T03:17:00+00:00", "2027-03-13T04:17:00+00:00"))):  # EDT
    c = {"hometownDiscount": {"tradeDeadline": cfg_dl}}
    go = [r for r in runs + ("2027-01-29T04:17:00+00:00",) if 0 < DE.minutes_left(c, U(r)) <= DE.WINDOW]
    ok(len(go) == 1 and 30 < DE.minutes_left(c, U(go[0])) < 50, f"deadline eve ({cfg_dl}): exactly one run starts the refresh, 40-odd minutes before ({go})")
ok(DE.minutes_left({}, U("2027-01-30T04:17:00+00:00")) is None and DE.minutes_left({"hometownDiscount": {"tradeDeadline": "2027-01-29"}}, U("2027-01-30T04:17:00+00:00")) is None,
   "deadline eve: no deadline, or one without a time zone: nothing runs")

print(f"{n - fails}/{n} checks passed")
sys.exit(1 if fails else 0)
