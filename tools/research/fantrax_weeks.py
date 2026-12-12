"""Backfill raw/<season>/fantrax/standings_weeks.json from the git history of the Fantrax snapshot.

The nightly sync (tools/fantrax_api.py) files the standings after each finished week from now on; this replays every
committed version of raw/<season>/fantrax/snapshot.json, oldest first, through the same archive_week(), so the weeks
before it started are filled too. Needs a full clone (git fetch --unshallow). Existing weeks are kept unless --force.

  python tools/research/fantrax_weeks.py            backfill and print each week's scores
  python tools/research/fantrax_weeks.py --force    rebuild the file from git history only
"""
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import fantrax_api as FX  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(HERE))


def main():
    rel = os.path.relpath(FX.SNAP, ROOT).replace(os.sep, "/")
    revs = subprocess.run(["git", "log", "--reverse", "--format=%H", "--", rel], cwd=ROOT, capture_output=True,
                          text=True, check=True).stdout.split()
    weeks = {} if "--force" in sys.argv else FX._load(FX.WEEKS, {})
    have = set(weeks)
    replay = {}
    for h in revs:
        try:
            snap = json.loads(subprocess.run(["git", "show", f"{h}:{rel}"], cwd=ROOT, capture_output=True, text=True,
                                             check=True).stdout)
        except (subprocess.CalledProcessError, ValueError):
            continue
        FX.archive_week(snap, replay)
    cur = FX._load(FX.SNAP, None)
    if cur:
        FX.archive_week(cur, replay)
    for k, v in replay.items():
        if k not in have:
            weeks[k] = v
    with open(FX.WEEKS, "w", encoding="utf-8") as f:
        json.dump(weeks, f, indent=0, sort_keys=True)
    sc = FX.week_scores(weeks)
    print(f"{len(revs)} snapshot versions; weeks on file: {sorted(int(k) for k in weeks)}; scored: {sorted(sc)}")
    for n in sorted(sc):
        print(f"  week {n}: " + ", ".join(f"{t} {'-'.join(map(str, x))}" for t, x in sorted(sc[n].items())))


if __name__ == "__main__":
    main()
