"""Game logs: every player's NHL regular-season games this season, one row per game, for the game log on player pages.

The NHL stats API's per-game rows (isAggregate=false) for one game day at a time, from the same four skater reports
and one goalie report the live scoreboard reads, give every game's line with the league's categories in it (goals,
assists, PIM, shots, special-teams points, hits, blocks, takeaways, and the shot attempts / PP / PK ice time that Cor
is estimated from with the published Cor model), plus the team, opponent and home/road of the game. A game's Cor is
the one counted from its play-by-play (tools/pbp_cor.py, raw/<season>/cor/<date>.json) when that day is counted, else
the model's estimate. The NHL web API's
own game log has no hits, blocks or takeaways, and browsers can't read either API directly (no CORS header).

    python tools/research/game_log.py              fetch the days not stored yet (and re-read the last few)
    python tools/research/game_log.py --offline    publish from the stored days only (tests, no network)

Stores raw/<season>/gamelog/<date>.json, one file per game day: {"s": {nhl id: skater row}, "g": {nhl id: goalie row}}
(rows in COLS_S / COLS_G order). A stored day is final once it is REFETCH days old: the last REFETCH days are read
again each night, so a stat correction (a hit moved from one player to another) still lands; one that comes later is
noticed because the player's games no longer add up to his season line, and mend() reads that day again. A day the schedule
says had games but whose reports come back empty is not stored (a failed fetch never looks like a night off).
Publishes data/gl/<NHL team>.js (DP.gl[team]), each player under the NHL team he is with now, so a player page loads
one small file: {"day0": first day of the season, "p": {fantrax id: [[day, team, ...stats], ...]}}.
Also publishes data/streaks.js (DP.streaks): each player's current point and goal streaks and droughts, and each
goalie's quality starts, worked out from the same rows (see streaks() for the definitions).
"""
import datetime as dt
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import nhl_api as API  # noqa: E402
import scoreboard as SB  # noqa: E402
import pbp_cor as PC  # noqa: E402

CFG = json.load(open(os.path.join(ROOT, "config", "league.json"), encoding="utf-8"))
RAW = os.path.join(ROOT, *CFG.get("rawFolder", "raw/2026-27").split("/"), "gamelog")
OUT_DIR = os.path.join(ROOT, "data", "gl")
REFETCH = 3
MEND_DAYS = 20   # days one run reads again at most to find a later correction
COLS_S = ["team", "opp", "home", "g", "a", "pim", "sog", "stp", "hit", "blk", "tk", "sat", "pp", "shtoi", "toi", "att"]
# att: all his shot attempts, blocked and wide ones too, for the projection's backtest (asof.py). Days filed before
# December 24, 2026 don't have it and get it a few nights at a time (patch_att).
ATT_DAYS = 8
# sv: the NHL's saves (its save % is saves / shots; now and then a goal isn't counted as a shot, so 1 - GA/SA would be
# a little low; data audit, 2026-12-13). Days filed before then get it from one goalie report each (patch_saves).
COLS_G = ["team", "opp", "home", "gs", "w", "ga", "sa", "sho", "toi", "sv"]


def published():
    """Players (DP.players), the season's weeks and the Cor model from data/league.js, plus the NHL schedule."""
    src = open(os.path.join(ROOT, "data", "league.js"), encoding="utf-8").read()
    meta = json.loads(re.search(r"DP\.meta=(\{.*?\});\n", src, re.S).group(1))
    players = json.loads(re.search(r"DP\.players=(\[.*?\]);\n", src, re.S).group(1))
    m = re.search(r"DP\.nhl=(\{.*?\});\n", src, re.S)
    nhl = json.loads(m.group(1)) if m else {}
    return meta, players, nhl


def day_report(kind, rep, day, age=0.25):
    """One NHL stats report for one game day, one row per player per game (isAggregate=false keeps the team,
    opponent and home/road of each game, which the aggregated rows drop)."""
    url = f"{API.STATS}/{kind}/{rep}?isAggregate=false&isGame=true&cayenneExp={API.date_exp(day, day)}"
    d = API.get_paged(url, f"gl_{kind}_{rep}_{day}", max_age_days=age, uniq=("playerId", "gameId"))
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
        if re_.get("totalShotAttempts") is not None:
            rs[str(pid)].append(re_["totalShotAttempts"])
    rg = {}
    for pid, r in day_report("goalie", "summary", day).items():
        if not r.get("gamesPlayed"):
            continue
        rg[str(pid)] = [r.get("teamAbbrev") or "", r.get("opponentTeamAbbrev") or "", 1 if r.get("homeRoad") == "H" else 0,
                        r.get("gamesStarted") or 0, r["wins"], r["goalsAgainst"], r["shotsAgainst"], r["shutouts"],
                        round((r.get("timeOnIce") or 0) / 60.0, 2), r.get("saves")]
    return rs, rg


def patch_saves(path, day):
    """A day filed before the goalie rows kept the NHL's saves: add them from that day's goalie report (one request)."""
    rec = json.load(open(path, encoding="utf-8"))
    g = rec.get("g") or {}
    if not g or all(len(v) >= len(COLS_G) for v in g.values()):
        return False
    rep = day_report("goalie", "summary", day)
    for pid, v in g.items():
        r = rep.get(int(pid)) or rep.get(pid)
        if len(v) < len(COLS_G) and r is not None and r.get("saves") is not None:
            v.append(r["saves"])
    if any(len(v) < len(COLS_G) for v in g.values()):
        return False
    json.dump(rec, open(path, "w", encoding="utf-8"), separators=(",", ":"), sort_keys=True)
    return True


def patch_att(path, day):
    """A day filed before the skater rows kept all shot attempts: add them from that day's report. None:
    nothing to do; else whether every row has them now."""
    rec = json.load(open(path, encoding="utf-8"))
    rows = rec.get("s") or {}
    if not rows or all(len(v) >= len(COLS_S) for v in rows.values()):
        return None
    rep = day_report("skater", "realtime", day, age=30)   # (a day this old doesn't change any more)
    for pid, v in rows.items():
        r = rep.get(int(pid)) or {}
        if len(v) < len(COLS_S) and r.get("totalShotAttempts") is not None:
            v.append(r["totalShotAttempts"])
    if any(len(v) < len(COLS_S) for v in rows.values()):
        return False
    json.dump(rec, open(path, "w", encoding="utf-8"), separators=(",", ":"), sort_keys=True)
    return True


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
    got, skipped, att = 0, [], []
    d = day0
    while d <= last:
        key = d.isoformat()
        path = os.path.join(RAW, key + ".json")
        fresh = (today - d).days <= REFETCH
        if key in games_on and not API.OFFLINE:
            try:   # the day's Cor counted from play-by-play (stored once; re-read while the day is recent)
                PC.day_cor(key, today)
            except Exception as e:
                print(f"  ! Cor from play-by-play for {key}: {e}")
        if os.path.exists(path) and not fresh and key in games_on and not API.OFFLINE:
            try:
                if patch_saves(path, key):
                    print(f"  saves added to the goalie rows of {key}")
            except Exception as e:
                print(f"  ! saves for {key}: {e}")
            try:
                # (a day the NHL's report never completes is asked again each night: it must not take the turn of the ones after it)
                if att.count(True) < ATT_DAYS and len(att) < 3 * ATT_DAYS:
                    att += [x for x in [patch_att(path, key)] if x is not None]
            except Exception as e:
                print(f"  ! shot attempts for {key}: {e}")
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
    if att:
        print(f"  shot attempts added to {sum(att)} older days")
    return got, skipped


def behind(players):
    """NHL ids of the players whose stored games no longer add up to their season line (p.ytd, the NHL's totals as the build
    just read them). One whose number of games differs is left out: one of the two has a night the other hasn't yet."""
    S, G = {}, {}
    for fn in sorted(os.listdir(RAW)):
        if fn.endswith(".json"):
            rec = json.load(open(os.path.join(RAW, fn), encoding="utf-8"))
            for pid, r in rec.get("s", {}).items():
                S.setdefault(pid, []).append(r)
            for pid, r in rec.get("g", {}).items():
                G.setdefault(pid, []).append(r)
    off = set()
    for p in players:
        y, goalie = p.get("ytd"), p.get("pos") == "G"
        rows = (G if goalie else S).get(str(p.get("nhl"))) or []
        if not y or not rows or y[0] != len(rows):
            continue
        if goalie:   # GP, W, GAA, SV%, SHO
            if any(len(r) < len(COLS_G) or r[9] is None for r in rows):
                continue
            w, ga, sa, sho, toi, sv = (sum(r[i] for r in rows) for i in (4, 5, 6, 7, 8, 9))
            bad = w != y[1] or sho != y[4] or (toi and abs(ga * 60 / toi - y[2]) > .004) or (sa and abs(sv / sa - y[3]) > .00006)
        else:        # GP, Pt-D, G, A, PIM, SOG, STP, Hit, Blk, Tk, Cor
            bad = [sum(r[i] for r in rows) for i in range(3, 11)] != list(y[2:10])
        if bad:
            off.add(str(p["nhl"]))
    return off


def mend(players, today, was):
    """A correction the NHL made more than REFETCH days after the game (December 22's on the 27th: a hit moved from Marcus to
    Nick Foligno): the days those players played are read again, the newest first, until their games add up. was: who was
    off before this run read the last days (one who is only since then has a correction newer than his season line: the
    next build has it in both). Returns the days read."""
    off = set() if API.OFFLINE else behind(players) & was
    asked, mended = 0, []
    for fn in sorted((f for f in os.listdir(RAW) if f.endswith(".json")), reverse=True) if off else []:
        key, path = fn[:-5], os.path.join(RAW, fn)
        if (today - dt.date.fromisoformat(key)).days <= REFETCH:
            continue
        old = json.load(open(path, encoding="utf-8"))
        if not off & (set(old.get("s", {})) | set(old.get("g", {}))):
            continue
        if asked == MEND_DAYS:
            break
        asked += 1
        rs, rg = day_rows(key)
        body = {"s": rs, "g": rg}
        if body != old and len(rs) >= len(old.get("s", {})) and len(rg) >= len(old.get("g", {})):
            json.dump(body, open(path, "w", encoding="utf-8"), separators=(",", ":"), sort_keys=True)
            mended.append(key)
            off &= behind(players)
            if not off:
                break
    if asked:
        print(f"  stat corrections: {asked} older days read again, {', '.join(mended) or 'none'} changed" + (f"; {len(off)} players still differ from their season line" if off else ""))
    return asked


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
        cp = os.path.join(PC.raw_dir(), fn)
        counted = {}
        if os.path.exists(cp):   # one game a day per player: his counted Cor that day
            for g in json.load(open(cp, encoding="utf-8")).values():
                counted.update(g["pl"])
        for pid, r in rec.get("s", {}).items():
            p = by_nhl.get(int(pid))
            if not p or p.get("pos") == "G":
                continue
            h = dict(zip(COLS_S, r))
            c = counted[pid] if pid in counted else cor[0] * h["sat"] + cor[1] * h["pp"] + cor[2] * h["shtoi"] + cor[3] * 1
            logs.setdefault(p["id"], []).append([di, h["team"], h["opp"], h["home"], h["g"], h["a"], h["pim"], h["sog"], h["stp"], h["hit"], h["blk"], h["tk"], round(c, 1), round(h["toi"], 2)])
        for pid, r in rec.get("g", {}).items():
            p = by_nhl.get(int(pid))
            if not p or p.get("pos") != "G":
                continue
            h = dict(zip(COLS_G, r))
            sv = h.get("sv")
            logs.setdefault(p["id"], []).append([di, h["team"], h["opp"], h["home"], h["gs"], h["w"], h["ga"], h["sa"], h["sho"], round(h["toi"], 2),
                                                 sv if sv is not None else h["sa"] - h["ga"]])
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
               "gk": ["day", "team", "opp", "home", "GS", "W", "GA", "SA", "SHO", "TOI", "SV"], "p": body}
        txt = ("/* generated by tools/research/game_log.py - do not edit */\nwindow.DP=window.DP||{};DP.gl=DP.gl||{};DP.gl[" + json.dumps(name) + "]="
               + json.dumps(doc, separators=(",", ":"), sort_keys=True) + ";\n")
        path = os.path.join(OUT_DIR, name + ".js")
        if not os.path.exists(path) or open(path, encoding="utf-8").read() != txt:
            open(path, "w", encoding="utf-8").write(txt)
    for fn in os.listdir(OUT_DIR):
        if fn.endswith(".js") and fn not in keep:
            os.remove(os.path.join(OUT_DIR, fn))
    txt = ("/* generated by tools/research/game_log.py - do not edit */\nwindow.DP=window.DP||{};DP.streaks="
           + json.dumps(streaks(logs, players, day0), separators=(",", ":"), sort_keys=True) + ";\n")
    path = os.path.join(ROOT, "data", "streaks.js")
    if not os.path.exists(path) or open(path, encoding="utf-8").read() != txt:
        open(path, "w", encoding="utf-8").write(txt)
    return len(logs), sum(len(v) for v in logs.values()), len(files)


QS_LOW_SHOTS, QS_LOW_SV, RBS_SV = 20, 0.885, 0.850


def streaks(logs, players, day0):
    """Streaks from the game logs, for the Hot & Cold page and player pages (DP.streaks in data/streaks.js).

    Skaters, per player: [GP, point streak (games in a row, up to his latest game, with a goal or an assist), goals and
    assists in it, goal streak, games since his last goal (GP if none), games since his last point, longest point
    streak this season, day of his latest game]. A streak survives games he misses, as the NHL counts them.
    Goalies, Hockey-Reference's definitions: a quality start is a start with a save % at or above the season's league
    save % (all goalies' saves / shots in these logs), or at least .885 when he faced 20 shots or fewer; a really bad
    start is one under .850. Per goalie: [starts, quality starts, really bad starts, wins in a row in his latest starts,
    last-5 starts: starts, quality starts, shots, goals against, day of his latest game, saves]. Save % = saves / shots."""
    is_g = {p["id"]: p.get("pos") == "G" for p in players}
    sv_ = sa = 0
    for fid, rows in logs.items():
        if is_g.get(fid):
            for r in rows:
                sv_ += r[10]
                sa += r[7]
    lg = sv_ / sa if sa else None
    sk, gk, last = {}, {}, {}
    for fid, rows in logs.items():
        rows = sorted(rows)
        for r in rows:
            last[r[1]] = max(last.get(r[1], -1), r[0])
        if is_g.get(fid):
            st = [r for r in rows if r[4]]
            if not st:
                continue
            def qs(r):
                if not r[7]:
                    return False
                sv = r[10] / r[7]
                return sv >= QS_LOW_SV if r[7] <= QS_LOW_SHOTS and sv < (lg or 1) else (lg is not None and sv >= lg - 1e-9)
            def rbs(r):
                return bool(r[7]) and r[10] / r[7] < RBS_SV
            ws = 0
            for r in reversed(st):
                if not r[5]:
                    break
                ws += 1
            l5 = st[-5:]
            gk[fid] = [len(st), sum(qs(r) for r in st), sum(rbs(r) for r in st), ws,
                       len(l5), sum(qs(r) for r in l5), sum(r[7] for r in l5), sum(r[6] for r in l5), rows[-1][0], sum(r[10] for r in l5)]
            continue
        ps = pg = pa = gs = 0
        for r in reversed(rows):
            if r[4] + r[5] < 1:
                break
            ps, pg, pa = ps + 1, pg + r[4], pa + r[5]
        for r in reversed(rows):
            if r[4] < 1:
                break
            gs += 1
        since_g = next((i for i, r in enumerate(reversed(rows)) if r[4] > 0), len(rows))
        since_p = next((i for i, r in enumerate(reversed(rows)) if r[4] + r[5] > 0), len(rows))
        best = run = 0
        for r in rows:
            run = run + 1 if r[4] + r[5] > 0 else 0
            best = max(best, run)
        sk[fid] = [len(rows), ps, pg, pa, gs, since_g, since_p, best, rows[-1][0]]
    return {"day0": day0.isoformat(), "lgSv": round(lg, 6) if lg else None, "qs": [QS_LOW_SHOTS, QS_LOW_SV, RBS_SV],
            "teamLast": dict(sorted(last.items())), "sk": sk, "gk": gk, "bt": streak_test(logs, players)}


PT_BUCKETS, DRY_BUCKETS, BT_MIN_GP, SCORER = [(0, 0), (1, 2), (3, 4), (5, 999)], [(0, 3), (4, 7), (8, 999)], 10, 0.2


def streak_test(logs, players):
    """Do streaks carry on? Every skater game this season after his first 10, grouped by the point streak he brought
    into it (or, for scorers - a goal in 20%+ of his games so far - the goal drought): how often he got a point (goal)
    that night, against two expectations: his rate so far this season (streak included) and his preseason projection
    (chance of 1+ under a Poisson with his projected points or goals per game; players with a projection only).
    Rows: [low, high, games, hits, season-rate expectation (sum), projected games, projection expectation (sum)]."""
    import math
    pre = {p["id"]: p.get("pre") for p in players if p.get("pos") != "G"}
    pts = [[lo, hi, 0, 0, 0.0, 0, 0.0] for lo, hi in PT_BUCKETS]
    dry = [[lo, hi, 0, 0, 0.0, 0, 0.0] for lo, hi in DRY_BUCKETS]
    for fid, rows in logs.items():
        if fid not in pre:
            continue
        pr = pre[fid]
        lam = (pr[2] + pr[3]) / pr[0] if pr and pr[0] else None
        lamg = pr[2] / pr[0] if pr and pr[0] else None
        rows = sorted(rows)
        run = dr = npt = ngl = 0
        for i, r in enumerate(rows):
            if i >= BT_MIN_GP:
                got, goal = r[4] + r[5] > 0, r[4] > 0
                b = next(x for x in pts if x[0] <= run <= x[1])
                b[2] += 1
                b[3] += got
                b[4] += npt / i
                if lam is not None:
                    b[5] += 1
                    b[6] += 1 - math.exp(-lam)
                if ngl / i >= SCORER:
                    b = next(x for x in dry if x[0] <= dr <= x[1])
                    b[2] += 1
                    b[3] += goal
                    b[4] += ngl / i
                    if lamg is not None:
                        b[5] += 1
                        b[6] += 1 - math.exp(-lamg)
            p_ = r[4] + r[5] > 0
            run = run + 1 if p_ else 0
            dr = 0 if r[4] > 0 else dr + 1
            npt += p_
            ngl += r[4] > 0
    rnd = lambda b: [b[0], b[1], b[2], b[3], round(b[4], 2), b[5], round(b[6], 2)]
    return {"minGp": BT_MIN_GP, "scorer": SCORER, "pts": [rnd(b) for b in pts], "dry": [rnd(b) for b in dry]}


def evidence_day():
    """The first day whose games are not all in, as tools/build_data.py league_today() counts it: the NHL game day
    (Eastern, rolling over at 4 AM), or the next day once every game that night is final. The refresh the live job
    starts when a night's last game ends runs before 4 AM; on the game day alone that night stayed out of the game logs
    and the streaks until the next run, while the season totals already had it (2026-12-13: logs through Dec 11 next to
    season lines through Dec 12). A night read right after the horn is read again on the next runs (REFETCH)."""
    gd = SB.game_day(SB.now_utc())
    if API.OFFLINE:
        return gd
    try:
        d = API.get(f"{API.WEB}/score/{gd}", f"build_score_{gd}", max_age_days=0.005) or {}
        games = [g for g in d.get("games", []) if g.get("gameType") in (2, 3) and g.get("gameScheduleState") in (None, "OK")]
        if games and all(g.get("gameState") in SB.DONE for g in games):
            return gd + dt.timedelta(days=1)
    except Exception as e:
        print(f"  ! NHL scores for {gd} not read ({e}): game logs through {gd - dt.timedelta(days=1)}")
    return gd


def main():
    if "--offline" in sys.argv:
        API.OFFLINE = True
    meta, players, nhl = published()
    today = evidence_day() if "DP_TODAY" not in os.environ else dt.date.fromisoformat(os.environ["DP_TODAY"])
    was = behind(players) if os.path.isdir(RAW) else set()
    got, skipped = fetch(meta, nhl, today)
    try:
        got += mend(players, today, was)
    except Exception as e:
        print(f"  ! stat corrections not looked for: {e}")
    n, rows, nf = publish(meta, players, nhl)
    print(f"Game logs: {got} days read{' (no rows for ' + ', '.join(skipped) + ': kept out)' if skipped else ''}; "
          f"{rows} games for {n} players in {nf} team files -> data/gl/")


if __name__ == "__main__":
    main()
