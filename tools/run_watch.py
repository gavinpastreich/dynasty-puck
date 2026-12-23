"""Has one of the repository's timed jobs been failing for so long that somebody should know? (GitHub Actions only)

The alerts and the live scoreboard start many times a day, and a start that fails (ntfy or the NHL not answering, a
machine GitHub loses) is made up for by the next one. So those jobs carry `continue-on-error`: a failure shows red on the
job and fails no run, and nobody gets an email. This is what looks at the job's last runs instead, from a job that does
fail its run:

    python3 tools/run_watch.py alerts.yml alerts            the workflow's file, the job in it (its key or its name)
    python3 tools/run_watch.py live-score.yml score --hours 24 --own live-wake.yml

It fails when every run of the job that finished in the last --hours (24) failed, there were at least three of them and the
first is at least half that time ago, and the workflow it runs in (--own, else the same one) hasn't failed a run in the last
seven days: the first email after a day, then one a week for as long as it lasts. Only runs GitHub's own timer started
count for that, because GitHub writes to nobody about a run a job started. When GitHub's list can't be read it says so and passes.
Needs GH_TOKEN (the job's own, `actions: read`) and GITHUB_REPOSITORY.
"""
import datetime as dt
import json
import os
import sys
import urllib.request

AGAIN = 7   # days between two emails about the same job
LEAST = 3   # runs that have to have failed


def api(path):
    req = urllib.request.Request(f"https://api.github.com/repos/{os.environ['GITHUB_REPOSITORY']}/actions/{path}", headers={
        "Authorization": f"Bearer {os.environ['GH_TOKEN']}", "Accept": "application/vnd.github+json", "User-Agent": "DynastyPuckHQ"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))


def at(s):
    return dt.datetime.fromisoformat(str(s).replace("Z", "+00:00"))


def failing_since(workflow, job, hours, now, get=api):
    """(when the first of the failed runs started, how many) if every finished run of the job in the last `hours` failed,
    else None. A run the job was skipped or cancelled in says nothing."""
    runs = get(f"workflows/{workflow}/runs?status=completed&per_page=50")["workflow_runs"]
    first, n = None, 0
    for r in sorted(runs, key=lambda r: r["created_at"], reverse=True):
        if now - at(r["created_at"]) > dt.timedelta(hours=hours):
            break
        jobs = [j for j in get(f"runs/{r['id']}/jobs?per_page=50")["jobs"] if j["name"] == job]
        res = jobs[0]["conclusion"] if jobs else None
        if res == "success":
            return None
        if res in ("failure", "timed_out", "startup_failure"):
            first, n = at(r["created_at"]), n + 1
    return (first, n) if n >= LEAST and now - first >= dt.timedelta(hours=hours / 2) else None


def told(own, now, get=api):
    """Did a timed run of this workflow fail (= an email went out) in the last AGAIN days?"""
    since = now - dt.timedelta(days=AGAIN, hours=-6)
    runs = get(f"workflows/{own}/runs?event=schedule&status=failure&per_page=5")["workflow_runs"]
    return any(at(r["created_at"]) >= since for r in runs)


def main(argv):
    opt = {k: argv[argv.index(k) + 1] for k in ("--hours", "--own") if k in argv}
    workflow, job = argv[0], argv[1]
    hours, own = float(opt.get("--hours", 24)), opt.get("--own", workflow)
    now = dt.datetime.now(dt.timezone.utc)
    try:
        bad = failing_since(workflow, job, hours, now)
        if not bad:
            print(f"{workflow}: fine (not every run of the last {hours:.0f} hours failed)")
            return 0
        say = f"{workflow}: all {bad[1]} runs since {bad[0]:%b} {bad[0].day}, {bad[0]:%H:%M} UTC failed. The red job in any of them has the reason."
        if os.environ.get("GITHUB_EVENT_NAME", "schedule") != "schedule" or told(own, now):
            print("::warning title=Still failing::" + say)
            return 0
    except Exception as e:   # GitHub not answering is not the job's failure
        print(f"GitHub's list of runs couldn't be read ({type(e).__name__}): nothing to say this time")
        return 0
    print("::error title=Needs a look::" + say)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
