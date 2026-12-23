"""Starts a data refresh about 40 minutes before the trade deadline (.github/workflows/deadline-eve.yml).

The hometown discount goes to the team that had the player at the trade deadline. The site knows who had whom from the
nightly Fantrax snapshots, and a move is placed between the snapshot before it and the one that showed it
(E.htdInfo in assets/js/engine.js). Without help the window around the deadline would be most of deadline day; a refresh
40 minutes before 11:59 PM ET leaves one of about an hour (the refresh after the night's last game is the next).

GitHub starts this repository's timed jobs three to seven hours late (all of December 2026: asked for at 03:17 UTC, started
between 08:06 and 10:41), so a job timed for the minute would come hours after the deadline. This one is timed for the whole
day before it instead: a start within WAIT_MAX minutes of the deadline waits, right here, until it is time. The live
scoreboard, which is up on every game night, does the same from its own clock (session() in tools/scoreboard.py). Two
refreshes instead of one do no harm. On every other day of the year it says no and stops.

    python tools/deadline_eve.py --dry    says what it would do, waits for nothing
    python tools/deadline_eve.py          needs GH_TOKEN (`actions: write`) and GITHUB_REPOSITORY
"""
import datetime as dt
import json
import os
import sys
import time

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
BEFORE = 40      # minutes before the deadline the refresh starts
WAIT_MAX = 340   # minutes a run may wait for that moment (GitHub stops a job after 360)


def minutes_left(cfg, now):
    """Minutes from now to the configured trade deadline (None when there's none, or it can't be read)."""
    s = (cfg.get("hometownDiscount") or {}).get("tradeDeadline")
    try:
        d = dt.datetime.fromisoformat(str(s))
    except (TypeError, ValueError):
        return None
    if d.tzinfo is None:
        return None
    return (d - now).total_seconds() / 60


def wait_for(m):
    """Minutes to wait before the refresh starts, for m minutes to the deadline; None = not tonight, or too late."""
    if m is None or not 0 < m <= BEFORE + WAIT_MAX:
        return None
    return max(0.0, m - BEFORE)


def dispatch():
    import urllib.request
    req = urllib.request.Request(f"https://api.github.com/repos/{os.environ['GITHUB_REPOSITORY']}/actions/workflows/refresh-data.yml/dispatches",
                                 data=json.dumps({"ref": "main"}).encode(), method="POST",
                                 headers={"Authorization": f"Bearer {os.environ['GH_TOKEN']}", "Accept": "application/vnd.github+json",
                                          "User-Agent": "DynastyPuckHQ"})
    urllib.request.urlopen(req, timeout=30).read()


def main(argv, now=None, sleep=time.sleep, go=dispatch):
    with open(os.path.join(ROOT, "config", "league.json"), encoding="utf-8") as f:
        cfg = json.load(f)
    m = minutes_left(cfg, now or dt.datetime.now(dt.timezone.utc))
    w = wait_for(m)
    print(f"trade deadline: {(cfg.get('hometownDiscount') or {}).get('tradeDeadline')}; "
          + (f"{m:.0f} minutes away" if m is not None else "not set")
          + (f"; the data refresh starts in {w:.0f} minutes" if w is not None else "; nothing to do"), flush=True)
    if w is None or "--dry" in argv:
        return 0
    sleep(w * 60)
    for i in range(5):
        try:
            go()
            print("Started the data refresh before the trade deadline")
            return 0
        except Exception as e:
            print(f"  ! GitHub didn't take it ({type(e).__name__}); again in a minute", flush=True)
            sleep(60)
    return 1   # worth an email: it is tonight or never


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
