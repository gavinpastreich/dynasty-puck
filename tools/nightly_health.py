"""What went wrong in the nightly refresh, and whether the commissioner gets an email about it.

A source that is down for a night, a list that comes back half empty, a deployment GitHub refuses: nearly everything that
goes wrong at night is right again the next night, and the site keeps its last good data in between. An email for each of
those (35 of them from December 12 to 22, 2026) only teaches people to ignore the one that matters. So the refresh job
never fails its run. It writes down what went wrong (`note`), and the run's second job decides (`verdict`):

  - a problem that is gone the next night is a yellow note on that night's run, nothing else
  - a problem that is still there after its time in WAIT fails the run (GitHub emails), and again every AGAIN days. A check
    of the app's own numbers that fails is told once: the site is up to date, and nobody can do more than have it looked at
  - a run a person started (a push to config/ or raw/, "Run workflow") fails at once when nothing could be built from what
    they changed: they are waiting for it. Not when the NHL's servers were down: that passes
  - only a run that emails somebody counts: GitHub writes to whoever started it, and nobody gets mail about runs the live
    scoreboard or the alerts job started

What is still wrong is kept in data/health.json: {"problems": {key: {"since", "runs", "say", "told"}}}. The file is only
written (and committed) when that changes, so a season without trouble adds nothing.

    python tools/nightly_health.py note build "the last line of the log"    the refresh job, for something that went wrong
    python tools/nightly_health.py gate       ... what the data gate held back (tools/data_gate.js, after --publish)
    python tools/nightly_health.py checks     ... runs CHECKS on tonight's data and notes the ones that fail
    python tools/nightly_health.py out        ... all of it as the step's output `notes`, for the second job
    python tools/nightly_health.py verdict    the second job, on a fresh checkout of main (reads NOTES, GITHUB_EVENT_NAME,
                                              GITHUB_ACTOR); exit 1 = the run fails and GitHub emails
"""
import datetime as dt
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.request

ROOT = os.environ.get("DP_ROOT") or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NOTE = os.path.join(ROOT, "tools", "cache", "nightly_notes.json")   # this run's (not committed)
GATE = os.path.join(ROOT, "tools", "cache", "data_gate.json")       # what tools/data_gate.js held back in this run
HEALTH = os.path.join(ROOT, "data", "health.json")
# the checks that read tonight's data (tools/test); each prints FAIL lines and exits non-zero
CHECKS = ("check_scoreboard.js", "check_trade.js", "check_radar.js", "check_draft.js", "check_weekly.js", "check_season.js",
          "check_fantrax.py", "check_depthlog.py", "check_nhlmoves.py", "check_gamelog.py", "check_nhlteams.py", "check_wjclog.py",
          "check_wjcresults.py", "check_live.py", "check_pbpcor.py", "check_avail.py", "check_dfo.py", "check_gate.js",
          "check_nightly.py", "check_lastgood.py", "check_sheetfeeds.js")
# run after them, and only told in the run itself, never by email: they compare two sources that can be a night apart
REPORTS = ("check_facts.py",)
# these look at a season that is being played (odds, weights, the next lock): after the last regular week's lock their
# questions have no answer (all of them stop or fail on the data moved to the playoffs, April or July;
# the Google Sheet files' and the facts' go by Fantrax's standings, which start over with its new league)
IN_SEASON = ("check_scoreboard.js", "check_trade.js", "check_weekly.js", "check_season.js", "check_sheetfeeds.js", "check_facts.py")
# from the day the site moves to a new season until EARLY weeks are played these have too little to look at (no games, no
# results, no draft board): they run and the run shows what they say, but nobody is emailed about it
EARLY, YOUNG = 4, IN_SEASON + ("check_draft.js", "check_gamelog.py", "check_nhlteams.py", "check_pbpcor.py")
CHECK_SECS = 240
SAY = 700      # the longest a problem may be told: a half-done season set-up names every file and setting that is missing
AGAIN = 7      # days between two emails about the same thing
# hours a problem may last before anyone is told. The refresh runs two to four times a day, so 40 hours is two nights and
# several tries. What only an extra page shows (shot quality, game logs ...) can wait longer
WAIT = {"site": 40, "fantrax": 60, "checks": 72, "held": 96}
# after the season nothing moves (Fantrax renews leagues, lines and injury lists empty): two weeks, and told once, not weekly
SUMMER = {"fantrax": 14 * 24, "held": 14 * 24}
SECRETS = ("FANTRAX_API_KEY", "DP_LEAGUE_KEY", "GH_TOKEN", "GITHUB_TOKEN")
SOURCE_DOWN = re.compile(r"IncompleteReport|HTTP Error (429|5\d\d)|timed out|URLError|Connection|Temporary failure")


def clean(text, n=300):
    """One line, fit for a public file: no secrets, no key in an address, no control characters."""
    text = str(text)
    for k in SECRETS:
        v = os.environ.get(k, "").strip()
        if len(v) > 5:
            text = text.replace(v, "***")
    text = re.sub(r"(?i)([?&][a-z_-]*key=)[^&#\s]*", r"\1***", text)
    text = re.sub(r"\s+", " ", re.sub("[^\x20-\x7e\u00a0-\uffff]+", " ", text)).strip()
    return text if len(text) <= n else text[: n - 1].rstrip() + "…"


def load(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            x = json.load(f)
        return x if isinstance(x, type(default)) else default
    except (OSError, ValueError):
        return default


def notes():
    x = load(NOTE, {})
    return {"ran": list(x.get("ran") or []), "problems": dict(x.get("problems") or {})}


def write_notes(x):
    os.makedirs(os.path.dirname(NOTE), exist_ok=True)
    with open(NOTE, "w", encoding="utf-8") as f:
        json.dump(x, f)


def note(key, say):
    x = notes()
    x["problems"][key] = clean(say, SAY)
    write_notes(x)


def ran(part):
    x = notes()
    x["ran"] = sorted(set(x["ran"]) | {part})
    write_notes(x)


def gate_notes():
    """The data gate's sentences as problems: "gate" when nothing was published, else one per part held back."""
    for say in load(GATE, []):
        m = re.match(r"(?:Last good (.+?) kept|(Daily Faceoff \S+) not used)", say)
        if m:
            note("held:" + (m.group(1) or m.group(2)), say)
        else:
            note("gate", clean(say, 170) + " | If the drop is real: Actions, Nightly data refresh, Run workflow, with \"Publish anyway\" ticked.")
    ran("held")


def run_checks(names=CHECKS + REPORTS, secs=CHECK_SECS, now=None):
    """Runs the checks and notes the failures by name. Never stops the job: the site has its data by now."""
    try:
        with open(os.path.join(ROOT, "data", "league.js"), encoding="utf-8") as f:
            pub = published(f.read())
    except OSError:
        pub = {}
    now, last, full = now or dt.datetime.now(dt.timezone.utc), pub.get("last_lock"), pub.get("full_lock")
    over, young = last and now >= last, full and now < full
    for name in names:
        if over and name in IN_SEASON:
            print(f"{name}: not run, the regular season's last week has locked")
            continue
        path = os.path.join(ROOT, "tools", "test", name)
        if not os.path.exists(path):   # (the live branch and the preview don't always have the same ones)
            continue
        exe = sys.executable if name.endswith(".py") else (shutil.which("node") or "node")
        try:
            r = subprocess.run([exe, path], cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=secs)
            text, code = r.stdout.decode("utf-8", "replace"), r.returncode
        except subprocess.TimeoutExpired:
            text, code = f"stopped after {secs} seconds", 1
        except OSError as e:
            text, code = str(e), 1
        print(text.rstrip(), flush=True)
        if code and young and name in YOUNG:
            print(f"{name}: not counted, the season has fewer than {EARLY} weeks to check")
        elif code:
            rows = [x.strip() for x in text.splitlines() if x.strip()]
            bad = [x for x in rows if x.startswith(("FAIL", "✗ "))] or [x for x in rows if "Error" in x] or rows[-1:]
            if name in REPORTS:
                print(f"::warning title={name}::" + clean(" | ".join(bad[:3])))
                continue
            note("checks:" + name.split(".")[0], f"{name}: " + " | ".join(bad[:2]))
    ran("checks")


def moment(s):
    """A time as the files write it (with a zone or, for the build's own, without: UTC), else None."""
    try:
        t = dt.datetime.fromisoformat(str(s).replace("Z", "+00:00"))
    except ValueError:
        return None
    return t if t.tzinfo else t.replace(tzinfo=dt.timezone.utc)


def published(text):
    """{built, fetched (Fantrax's last answer), end (the fantasy season's last day), last_lock (of the regular season's last
    week), full_lock (of the week after the first EARLY ones)} from a data/league.js."""
    built = re.search(r'"built":"([^"]+)"', text)
    fx = re.search(r'"fantrax":\{.*?"fetched":"([^"]+)"', text, re.S)
    ends = re.findall(r'"end":"(\d{4}-\d\d-\d\d)"', text.split("DP.nhl=")[0])
    locks = sorted(x for x in map(moment, re.findall(r'\{"n":\d+,"po":0,[^{}]*"lock":"([^"]+)"', text)) if x)
    return {"last_lock": max(locks, default=None), "full_lock": locks[EARLY] if len(locks) > EARLY else None, "built": moment(built.group(1)) if built else None, "fetched": moment(fx.group(1)) if fx else None,
            "end": max(ends) if ends else None}


def live_site(url, fetch=None):
    """When the data on the site itself was built (its first few KB), or None when the site can't be read from here."""
    try:
        if fetch:
            text = fetch(url)
        else:
            req = urllib.request.Request(url, headers={"User-Agent": "DynastyPuckHQ nightly check", "Range": "bytes=0-4000"})
            with urllib.request.urlopen(req, timeout=30) as r:
                text = r.read(4001).decode("utf-8", "replace")
        m = re.search(r'"built":"([^"]+)"', text)
        return moment(m.group(1)) if m else None
    except Exception as e:
        print(f"the live site couldn't be read ({clean(e, 120)}): judged by the data in the repository")
        return None


def family(key):
    return key.split(":")[0]


def when(t):
    return f"{t:%b} {t.day}"


def once_more(p):
    """The runs a problem has been seen in, counted to 3: after that the file stays as it is while the problem lasts."""
    return min(3, int((p or {}).get("runs") or 0) + 1)


def merge(health, tonight, pub, site_built, now):
    """The problems on file after tonight: kept with the time they were first seen, new ones added, solved ones gone.
    A part that didn't run tonight (the checks, when the build stopped) says nothing about its old problems."""
    old = dict(health.get("problems") or {})
    ran, new = set(tonight.get("ran") or []), dict(tonight.get("problems") or {})
    out = {}
    for k, p in old.items():
        if k not in new and family(k) not in ran and family(k) in ("held", "checks"):
            out[k] = p
    for k, say in new.items():
        if family(k) in ("held", "checks"):
            p = old.get(k) or {"since": f"{now:%Y-%m-%dT%H:%MZ}"}
            out[k] = dict(p, runs=once_more(p), say=clean(say, SAY))
    # the two that have their own clock: the data's age. Whatever stopped it tonight is the reason given
    seen = [t for t in (pub.get("built"), site_built) if t]
    if seen and (now - min(seen)).total_seconds() > 24 * 3600:
        t = min(seen)
        why = [clean(new[k], SAY) for k in ("build", "gate", "publish", "died") if new.get(k)]
        if site_built and pub.get("built") and pub["built"] - site_built > dt.timedelta(hours=12):
            why.append("newer data is ready but isn't on the site (the deployment)")
        out["site"] = dict(old.get("site") or {}, since=f"{t:%Y-%m-%dT%H:%MZ}", runs=once_more(old.get("site")),
                           say=clean(f"The site's data is from {when(t)}: every refresh since then stopped. " + " | ".join(why), SAY + 200))
    f = pub.get("fetched")
    if f and (now - f).total_seconds() > 24 * 3600:
        out["fantrax"] = dict(old.get("fantrax") or {}, since=f"{f:%Y-%m-%dT%H:%MZ}", runs=once_more(old.get("fantrax")),
                              say=f"Fantrax hasn't answered since {when(f)}: rosters, lineups and standings are from then. If the API key "
                                  "ran out, a new one goes in the repository secret FANTRAX_API_KEY (docs/COMMISSIONER.md, \"Fantrax API key\").")
    return {"problems": dict(sorted(out.items()))}


def due(health, now, summer=False):
    """The problems somebody should be told about now: older than their time, and not told in the last AGAIN days."""
    out = []
    for k, p in health["problems"].items():
        t, told = moment(p.get("since")), moment(p.get("told"))
        wait = (SUMMER if summer else {}).get(family(k), WAIT[family(k)])
        if t and (now - t).total_seconds() < wait * 3600 or int(p.get("runs") or 0) < 2:
            continue
        if told and (family(k) == "checks" or summer and family(k) in SUMMER or (now - told).total_seconds() < (AGAIN * 24 - 6) * 3600):
            continue
        out.append(k)
    return out


def verdict(tonight, health, pub, site_built, now, event, actor):
    """(the new health file, lines to print, does the run fail)."""
    new = merge(health, tonight, pub, site_built, now)
    summer = bool(pub.get("end")) and f"{now:%Y-%m-%d}" > pub["end"]
    person = event in ("push", "workflow_dispatch") and not actor.endswith("[bot]")
    emails = event == "schedule" or person
    probs, lines, fail = tonight.get("problems") or {}, [], False
    tell = due(new, now, summer) if emails else []
    for k in tell:
        p = new["problems"][k]
        p["told"] = f"{now:%Y-%m-%dT%H:%MZ}"
        lines.append(f"::error title=Needs a look::Since {when(moment(p['since']))}: {p['say']}")
        fail = True
    stopped = [k for k in ("build", "gate", "publish", "died") if probs.get(k)]
    for k in stopped:
        if person and not fail and not SOURCE_DOWN.search(probs[k]):
            lines.append(f"::error title=Nothing published::{clean(probs[k], SAY)}")
            fail = True
        elif "site" not in tell:
            lines.append(f"::warning title=Nothing published this time, the site keeps its last good data::{clean(probs[k], SAY)}")
    for k, p in new["problems"].items():
        if k not in tell and k != "site":
            lines.append(f"::warning title=Since {when(moment(p['since']))}, no email yet::{p['say']}" if not p.get("told") else
                         f"::warning title=Since {when(moment(p['since']))} (told {when(moment(p['told']))})::{p['say']}")
    if not lines:
        lines.append("Nothing needs a look: the refresh ran to its end and the site's data is current.")
    return new, lines, fail


def main(argv):
    cmd = argv[0] if argv else ""
    if cmd == "note" and len(argv) >= 3:
        note(argv[1], " ".join(argv[2:]))
    elif cmd == "gate":
        gate_notes()
    elif cmd == "checks":
        run_checks()
    elif cmd == "out":
        line = "notes=" + json.dumps(notes())
        print(line)
        if os.environ.get("GITHUB_OUTPUT"):
            with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as f:
                f.write(line + "\n")
    elif cmd == "verdict":
        now = moment(os.environ.get("DP_NOW") or "") or dt.datetime.now(dt.timezone.utc)
        try:
            tonight = json.loads(os.environ.get("NOTES") or "")
            assert isinstance(tonight, dict)
        except (ValueError, AssertionError):   # the refresh job never got to its last step: its machine died, or the download of the tools failed
            tonight = {"ran": [], "problems": {"died": "The refresh job stopped before its end (GitHub's machine, or a download it needs). Its log has more."}}
        with open(os.path.join(ROOT, "data", "league.js"), encoding="utf-8") as f:
            pub = published(f.read())
        with open(os.path.join(ROOT, "config", "league.json"), encoding="utf-8") as f:
            try:
                site = (json.load(f).get("alerts") or {}).get("siteUrl") or ""
            except ValueError:
                site = ""
        health = load(HEALTH, {})
        new, lines, fail = verdict(tonight, health, pub, live_site(site + "data/league.js") if site else None, now,
                                   os.environ.get("GITHUB_EVENT_NAME", "schedule"), os.environ.get("GITHUB_ACTOR", ""))
        if new["problems"] != (health.get("problems") or {}):
            with open(HEALTH, "w", encoding="utf-8") as f:
                json.dump(new, f, indent=1, sort_keys=True, ensure_ascii=False)
                f.write("\n")
        print("\n".join(lines))
        return 1 if fail else 0
    else:
        print(__doc__)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
