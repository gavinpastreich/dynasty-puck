"""Is the trade deadline less than 75 minutes away? (.github/workflows/deadline-eve.yml)

The hometown discount goes to the team that had the player at the trade deadline. The site knows who had whom from the
nightly Fantrax snapshots, and a move is placed between the snapshot before it and the one that showed it
(E.htdInfo in assets/js/engine.js). The nightly runs land at 1:17 AM and 6:17 AM Eastern, so without help the window
around the deadline would be most of deadline day. On the deadline's night this starts the data refresh about 40
minutes before 11:59 PM ET, which leaves a window of about an hour around the deadline (the 1:17 AM run is the next).
Every other night it says no and nothing runs.

    python tools/deadline_eve.py      prints the minutes left; sets go=1 in $GITHUB_OUTPUT when 0 < minutes <= 75
"""
import datetime as dt
import json
import os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
WINDOW = 75  # minutes: the workflow runs at 03:17 and 04:17 UTC, 42 minutes before 11:59 PM ET in winter (EST) or summer (EDT)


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


def main():
    with open(os.path.join(ROOT, "config", "league.json"), encoding="utf-8") as f:
        cfg = json.load(f)
    m = minutes_left(cfg, dt.datetime.now(dt.timezone.utc))
    go = m is not None and 0 < m <= WINDOW
    print(f"trade deadline: {(cfg.get('hometownDiscount') or {}).get('tradeDeadline')}; "
          + (f"{m:.0f} minutes away" if m is not None else "not set") + ("; starting the data refresh" if go else "; nothing to do"))
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a") as f:
            f.write(f"go={'1' if go else ''}\n")


if __name__ == "__main__":
    main()
