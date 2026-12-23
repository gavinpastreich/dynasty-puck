"""Rebuild raw/<season>/fantrax/minors_slots.json (where each MNR player was, from when) from the snapshots in git's history.

    python tools/research/slot_history.py        in a full clone (seconds; tools/go_live.sh prepare runs it)

The nightly sync keeps the file up to date by itself (tools/fantrax_api.py note_slots()); this fills in what happened before
the file existed, or during a time it wasn't kept.
"""
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import fantrax_api as FX  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def git(*a):
    return subprocess.run(["git", "-C", ROOT, *a], capture_output=True, text=True, check=True).stdout


def main():
    path = os.path.relpath(FX.SNAP, ROOT).replace(os.sep, "/")
    snaps = {}
    for h in git("log", "--format=%H", "HEAD", "--", path).split():
        d = json.loads(git("show", f"{h}:{path}"))
        # a night when Fantrax refused was stored as an empty league (Dec 16-17, 2026)
        if d.get("fetched") and len(d.get("rosters") or {}) >= FX.MIN_ROSTERED:
            snaps[d["fetched"]] = d
    slots = {}
    for t in sorted(snaps):
        FX.note_slots(snaps[t], slots)
    with open(FX.SLOTS, "w", encoding="utf-8") as f:
        json.dump(slots, f, indent=0, sort_keys=True)
    print(f"{len(snaps)} snapshots, {len(slots)} MNR players, {sum(len(x) for x in slots.values())} entries")


if __name__ == "__main__":
    main()
