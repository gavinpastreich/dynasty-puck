"""Starts the live scoreboard when none is up (.github/workflows/live-wake.yml, on GitHub's timer).

The timer used to start live-score.yml itself. One run of it stays up for five hours and starts its own successor, so nearly
every timed start had to wait behind it and was cancelled when the successor came: 38 "cancelled" runs in the twelve days
to December 22, 2026. Here a start is only asked for when no run is up or waiting, so there is nothing to cancel.

    python3 tools/live_wake.py      needs GH_TOKEN (`actions: write`) and GITHUB_REPOSITORY; never fails
"""
import json
import os
import sys
import time
import urllib.request

WORKFLOW = os.environ.get("DP_LIVE_WORKFLOW", "live-score.yml")
UP = ("in_progress", "queued", "pending", "waiting", "requested")


def api(path, body=None):
    req = urllib.request.Request(f"https://api.github.com/repos/{os.environ['GITHUB_REPOSITORY']}/actions/workflows/{WORKFLOW}/{path}",
                                 data=json.dumps(body).encode() if body else None, method="POST" if body else "GET", headers={
        "Authorization": f"Bearer {os.environ['GH_TOKEN']}", "Accept": "application/vnd.github+json", "User-Agent": "DynastyPuckHQ"})
    with urllib.request.urlopen(req, timeout=30) as r:
        text = r.read().decode("utf-8")
    return json.loads(text) if text else {}


def wake(call=api, log=print, sleep=time.sleep):
    """True when a run was started."""
    for i in range(3):
        try:
            up = [r["status"] for r in call("runs?per_page=10")["workflow_runs"] if r["status"] in UP]
            if up:
                log(f"live scoreboard: {', '.join(up)}; nothing to start")
                return False
            call("dispatches", {"ref": os.environ.get("DP_LIVE_REF", "main")})
            log("live scoreboard: none was up, one is started")
            return True
        except Exception as e:
            log(f"  ! GitHub didn't answer ({type(e).__name__})")
            sleep(10 * (i + 1))
    log("live scoreboard: not started this time; the next timer, alert or refresh asks again")
    return False


if __name__ == "__main__":
    wake()
    sys.exit(0)
