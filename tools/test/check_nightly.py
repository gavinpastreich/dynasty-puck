"""Checks for what keeps the timed jobs honest and quiet: which troubles of the nightly refresh email somebody
(tools/nightly_health.py), saving to main while others push (tools/push_main.sh), the watch over the jobs that never fail a
run (tools/run_watch.py), starting the live scoreboard (tools/live_wake.py), the workflow files themselves, and no
subscriber's address in the alert emails' log (tools/alerts_email.py). No network:
the repositories are folders made here and GitHub is a stand-in. A few seconds.

    python tools/test/check_nightly.py
"""
import datetime as dt
import glob
import json
import os
import re
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import live_wake as LW  # noqa: E402
import nightly_health as H  # noqa: E402
import run_watch as RW  # noqa: E402

n = fails = 0


def ok(cond, msg):
    global n, fails
    n += 1
    if not cond:
        fails += 1
        print("FAIL", msg)


T0 = dt.datetime(2027, 1, 10, 10, 0, tzinfo=dt.timezone.utc)
hours = lambda k: dt.timedelta(hours=k)   # noqa: E731
FULL = ["checks", "held"]

# ---------------------------------------------------------------- 1. who is told what, and when


def nights(seq, event="schedule", actor="owner", every=12, end="2027-04-10", health=None, start=T0):
    """Runs the verdict over a row of nights: each {"p": problems, "built": hours ago, "site": ..., "fx": ..., "ran": ...}.
    Returns [(hours since the start, failed, lines)] and the health file at the end."""
    health, out = health or {}, []
    for i, x in enumerate(seq):
        now = start + hours(i * every)
        pub = {"built": now - hours(x.get("built", 0)), "fetched": now - hours(x.get("fx", 0)), "end": end}
        site = None if x.get("site", 0) is None else now - hours(x.get("site", x.get("built", 0)))
        health, lines, fail = H.verdict({"ran": x.get("ran", FULL), "problems": x.get("p", {})}, health, pub, site, now,
                                        x.get("event", event), x.get("actor", actor))
        out.append((i * every, fail, lines))
    return out, health


red = lambda out: [h for h, f, _ in out if f]   # noqa: E731

out, h = nights([{}, {}, {}])
ok(red(out) == [] and h == {"problems": {}} and "Nothing needs a look" in out[0][2][0], "quiet nights: no email, nothing on file")

bad = {"checks:check_season": "check_season.js: FAIL optimal bench"}
out, h = nights([{"p": bad}, {}, {"p": bad}, {}])
ok(red(out) == [] and h["problems"] == {}, "a check that fails one night and passes the next: no email (35 of those in December 2026)")
ok(any(x.startswith("::warning") for x in out[0][2]), "... but the run says so in yellow")

out, h = nights([{"p": bad}] * 40)   # twenty days
r = red(out)
ok(len(r) == 1 and 72 <= r[0] <= 84, f"a check failing for twenty days: told once, after three days ({r})")
out, h = nights([{"p": bad}] * 8 + [{}] + [{"p": bad}] * 8)
ok(len(red(out)) == 2, "... and again when it had passed in between")
out, h = nights([{"p": {"held:shot quality": "Last good shot quality kept"}}] * 40)
r = red(out)
ok(len(r) == 3 and 96 <= r[0] <= 108 and all(160 <= b - a <= 180 for a, b in zip(r, r[1:])), f"a source that sends nonsense for twenty days: told after four days, then weekly ({r})")

down = {"build": "The data build stopped: nhl_api.IncompleteReport: stats_skater_summary"}
out, h = nights([{"p": down, "ran": [], "built": 12 * i + 12} for i in range(3)] + [{}])
ok(red(out) == [], "the NHL's servers down for a day and a half: no email")
out, h = nights([{"p": down, "ran": [], "built": 12 * i + 12} for i in range(6)])
r = red(out)
ok(len(r) == 1 and 24 <= r[0] <= 48, f"... down for three days: one email ({r})")
ok("The site's data is from" in " ".join(out[r[0] // 12][2]) and "IncompleteReport" in " ".join(out[r[0] // 12][2]), "... that says since when, and why")

out, h = nights([{"site": 12 * i + 12, "built": 0} for i in range(6)])
ok(len(red(out)) == 1 and any("deployment" in x for o in out for x in o[2]), "data saved every night but the site not updated: told")
out, h = nights([{"site": None}] * 6)
ok(red(out) == [], "the site can't be read from the job: judged by the repository, no false email")

out, h = nights([{"fx": 12 * i + 12} for i in range(8)])
r = red(out)
ok(len(r) == 1 and 48 <= r[0] <= 60 and "FANTRAX_API_KEY" in " ".join(out[r[0] // 12][2]), f"an expired Fantrax key: told once after two and a half days, with what to do ({r})")
out, h = nights([{"fx": 12 * i + 12} for i in range(20)], end="2026-12-01")
ok(red(out) == [], "... in the summer: ten days without Fantrax tell nobody")
out, h = nights([{"fx": 12 * i + 12} for i in range(34)], end="2026-12-01")
ok(len(red(out)) == 1, "... but two weeks do")
out, h = nights([{"fx": 12 * i + 12, "p": {"held:Daily Faceoff lines": "Daily Faceoff lines not used"}} for i in range(150)], end="2026-12-01")
ok(len(red(out)) <= 2, f"... and once is enough: no weekly emails from April to September ({red(out)})")

out, h = nights([{"p": down, "ran": [], "built": 12 * i + 12, "event": "workflow_dispatch", "actor": "github-actions[bot]"} for i in range(6)])
ok(red(out) == [] and "told" not in h["problems"]["site"], "a run the live scoreboard started: never counted as told, GitHub emails nobody about it")
out, h = nights([{"p": down, "ran": [], "built": 84}], health=h, start=T0 + hours(72))
ok(red(out) == [0], "... the next one GitHub's timer starts does the telling")

out, _ = nights([{"p": {"build": "The data build stopped: KeyError: 'teams'"}, "ran": [], "event": "push"}])
ok(red(out) == [0], "a person changed the settings and the build stopped: told at once")
out, _ = nights([{"p": down, "ran": [], "event": "push"}])
ok(red(out) == [], "... unless it was the NHL's servers")
out, _ = nights([{"p": {"gate": "tonight has 100 players, the site 1300"}, "event": "workflow_dispatch"}])
ok(red(out) == [0], "a person's run that the data gate held back: told at once")

held = {"held:MoneyPuck shot quality": "Last good MoneyPuck shot quality kept: 3 players"}
out, h = nights([{"p": held}, {"p": held}, {"p": dict(down), "ran": [], "built": 12}, {"p": held}])
ok(h["problems"]["held:MoneyPuck shot quality"]["since"] == "2027-01-10T10:00Z", "a night on which the build stopped says nothing about an older problem: it keeps its date")
out, h2 = nights([{}], health=h, start=T0 + hours(48))
ok(h2["problems"] == {}, "... and it goes when a whole run doesn't have it")
_, a = nights([{"p": bad}] * 3)
_, b = nights([{"p": bad}], health=a, start=T0 + hours(36))
ok(a == b, "a problem that lasts doesn't rewrite the file every night")

os.environ["FANTRAX_API_KEY"] = "s3cretkey"
c = H.clean("x https://a.b/c?sport=NHL&apiKey=zzz&y=1 s3cretkey\n\x1b[31mred")
del os.environ["FANTRAX_API_KEY"]
ok("zzz" not in c and "s3cret" not in c and "\n" not in c and "\x1b" not in c, f"no key in what is written down ({c})")

# the real file, and the command line as the workflow calls it
with open(os.path.join(ROOT, "data", "league.js"), encoding="utf-8") as f:
    pub = H.published(f.read())
ok(all(pub.values()) and pub["fetched"] <= pub["built"] + hours(24) and re.fullmatch(r"20\d\d-0[345]-\d\d", pub["end"]) and hours(0) < H.moment(pub["end"]) - pub["last_lock"] < hours(24 * 40), f"data/league.js: built, Fantrax's last answer and the season's last day are found ({pub})")
with tempfile.TemporaryDirectory() as tmp:
    for d in ("data", "config", "tools/cache"):
        os.makedirs(os.path.join(tmp, d))
    with open(os.path.join(tmp, "data", "league.js"), "w") as f:
        f.write('DP.meta={"built":"2027-01-08T10:30","weeks":[{"end":"2027-04-10"}]};\nDP.nhl={};\nDP.league={"fantrax":{"a":{},"fetched":"2027-01-08T10:20Z"}};\n')
    with open(os.path.join(tmp, "config", "league.json"), "w") as f:
        f.write("{}")
    with open(os.path.join(tmp, "tools", "cache", "data_gate.json"), "w") as f:
        json.dump(["Last good shot quality kept: 3 players tonight, 800 on the site", "Daily Faceoff injuries not used: 2 rows"], f)
    env = dict(os.environ, DP_ROOT=tmp, GITHUB_OUTPUT=os.path.join(tmp, "out"), GITHUB_EVENT_NAME="schedule", GITHUB_ACTOR="x")
    go = lambda *a, **k: subprocess.run([sys.executable, os.path.join(ROOT, "tools", "nightly_health.py"), *a], env=dict(env, **k), capture_output=True, text=True)   # noqa: E731
    go("note", "build", "The data build stopped: x\ny")
    go("gate")
    go("out")
    line = open(env["GITHUB_OUTPUT"]).read()
    ok(line.count("\n") == 1 and set(json.loads(line[6:])["problems"]) == {"build", "held:shot quality", "held:Daily Faceoff injuries"}, f"the notes travel as one line ({line.strip()[:200]})")
    codes = [go("verdict", NOTES=line[6:], DP_NOW=t).returncode for t in ("2027-01-09T12:00Z", "2027-01-10T12:00Z", "2027-01-10T22:00Z")]
    ok(codes == [0, 1, 0], f"the verdict's exit codes over three runs ({codes})")
    # the model checks end with the regular season; the others go on
    os.makedirs(os.path.join(tmp, "tools", "test"))
    for x in ("check_trade.js", "check_dfo.py"):
        with open(os.path.join(tmp, "tools", "test", x), "w") as f:
            f.write("throw new Error('FAIL x')" if x.endswith("js") else "raise SystemExit('FAIL y')")
    with open(os.path.join(tmp, "data", "league.js"), "a") as f:
        f.write('{"n":24,"po":0,"start":"2027-03-15","end":"2027-03-21","lock":"2027-03-15T15:00:00-04:00"},{"n":25,"po":1,"lock":"2027-03-22T19:00:00-04:00"}')
    code = ("import sys, datetime as d; sys.path.insert(0, sys.argv[1]); import nightly_health as H; "
            "H.run_checks(('check_trade.js', 'check_dfo.py'), now=d.datetime.fromisoformat(sys.argv[2])); print('KEYS', sorted(k for k in H.notes()['problems'] if k[:3] == 'che'))")
    got = []
    for t in ("2027-03-16T00:00+00:00", "2027-03-14T00:00+00:00"):
        r = subprocess.run([sys.executable, "-c", code, os.path.join(ROOT, "tools"), t], env=env, capture_output=True, text=True)
        got.append(r.stdout.strip().splitlines()[-1:])
    ok(got == [["KEYS ['checks:check_dfo']"], ["KEYS ['checks:check_dfo', 'checks:check_trade']"]], f"after the last regular week's lock only the data checks run ({got}, {r.stderr[-300:]})")
    # what compares two sources is told in the run, never by email, and not after the season; a check that failed is named with its line
    for x, say in (("check_facts.py", "✗ cap: payroll (615 facts, 1 different)\\n    ✗ BHHC: 1.5"), ("check_sheetfeeds.js", "✗ rosters: a team is missing\\n❌ 171/172 ok")):
        with open(os.path.join(tmp, "tools", "test", x), "w", encoding="utf-8") as f:
            f.write(f"print('{say}'); raise SystemExit(1)" if x.endswith("py") else f"console.log('{say}'); process.exit(1)")
    code2 = code.replace("('check_trade.js', 'check_dfo.py')", "('check_sheetfeeds.js',) + H.REPORTS").replace("if k[:3] == 'che'))", "if 'fact' in k or 'sheet' in k), H.notes()['problems'].get('checks:check_sheetfeeds'))")
    got = []
    for t in ("2027-03-16T00:00+00:00", "2027-03-14T00:00+00:00"):
        os.remove(os.path.join(tmp, "tools", "cache", "nightly_notes.json"))
        r = subprocess.run([sys.executable, "-c", code2, os.path.join(ROOT, "tools"), t], env=env, capture_output=True, text=True, encoding="utf-8")
        got.append((r.stdout.strip().splitlines()[-1:], [x for x in r.stdout.splitlines() if x.startswith("::warning")]))
    ok(got == [(["KEYS [] None"], []), (["KEYS ['checks:check_sheetfeeds'] check_sheetfeeds.js: ✗ rosters: a team is missing"], ["::warning title=check_facts.py::✗ cap: payroll (615 facts, 1 different) | ✗ BHHC: 1.5"])],
       f"a fact that differs is a line in the run, not a problem for the next job ({got}, {r.stderr[-300:]})")
    with open(os.path.join(tmp, "data", "league.js"), "w") as f:
        f.write(",".join('{"n":%d,"po":0,"start":"2027-10-01","end":"2027-10-07","lock":"%s"}' % (i + 1, x) for i, x in enumerate(
            ("2027-09-28T19:00:00-04:00", "2027-10-04T19:00:00-04:00", "2027-10-11T19:00:00-04:00", "2027-10-18T19:00:00-04:00", "2027-10-25T19:00:00-04:00", "2028-03-20T19:00:00-04:00"))))
    got = []
    for t in ("2027-08-10T00:00+00:00", "2027-10-25T22:59+00:00", "2027-10-25T23:01+00:00"):
        os.remove(os.path.join(tmp, "tools", "cache", "nightly_notes.json"))
        r = subprocess.run([sys.executable, "-c", code, os.path.join(ROOT, "tools"), t], env=env, capture_output=True, text=True)
        got.append((r.stdout.strip().splitlines()[-1:], "check_trade.js: not counted" in r.stdout))
    ok(got == [(["KEYS ['checks:check_dfo']"], True)] * 2 + [(["KEYS ['checks:check_dfo', 'checks:check_trade']"], False)],
       f"a new season's first four weeks: what the season's own checks miss is shown, nobody is emailed ({got}, {r.stderr[-300:]})")
    r = go("verdict", NOTES="", DP_NOW="2027-01-08T12:00Z")
    ok(r.returncode == 0 and "stopped before its end" in r.stdout, "a refresh job that died without a word: noted, no email the first time")

# ---------------------------------------------------------------- 2. saving to main while others push
SH = lambda cmd, cwd, **k: subprocess.run(["bash", "-c", cmd], cwd=cwd, capture_output=True, text=True, env=dict(os.environ, GIT_CONFIG_GLOBAL="/dev/null", **k))   # noqa: E731
ME = "git config user.name t && git config user.email t@example.com"
with tempfile.TemporaryDirectory() as tmp:
    SH(f"git init -q --bare -b main o.git && git clone -q o.git a && cd a && {ME} && git checkout -q -b main; for i in 1 2 3; do echo $i > f$i; git add -A; git commit -qm c$i; done; git push -q origin main; cd .. && git clone -q o.git b && cd b && {ME}", tmp)
    push = lambda d: SH(f"bash {ROOT}/tools/push_main.sh", os.path.join(tmp, d), PUSH_WAIT="0")   # noqa: E731
    main_has = lambda f: SH(f"git show main:{f}", os.path.join(tmp, "o.git")).stdout.strip()   # noqa: E731
    clone = f"git clone -q --depth 1 file://{tmp}/o.git"   # (GitHub's checkout is one commit deep)
    SH(f"{clone} n1 && cd n1 && {ME} && echo night > f1 && git commit -qam n", tmp)
    SH("echo other > f2 && git commit -qam o && git push -q origin main", os.path.join(tmp, "b"))
    r = push("n1")
    ok(r.returncode == 0 and main_has("f1") == "night" and main_has("f2") == "other", f"somebody pushed another file meanwhile: both are on main ({r.stdout + r.stderr})")
    SH(f"{clone} n2 && cd n2 && {ME} && printf 'a\\nb\\n' > f1 && git commit -qam n", tmp)
    SH("git pull -q && echo newer > f1 && git commit -qam o && git push -q origin main", os.path.join(tmp, "b"))
    r = push("n2")
    ok(r.returncode == 1 and main_has("f1") == "newer" and SH("git status --porcelain; ls .git/rebase-merge 2>/dev/null", os.path.join(tmp, "n2")).stdout == "", f"... the same file: theirs stays, exit 1, nothing half done ({r.stdout + r.stderr})")
    SH(f"{clone} n3 && cd n3 && {ME} && echo x > f3 && git commit -qam n && git remote set-url origin /nowhere", tmp)
    ok(push("n3").returncode == 1, "GitHub not there: exit 1")

# ---------------------------------------------------------------- 3. the watch over the jobs that never fail a run


def github(runs, fails_=()):
    """A stand-in: runs = [(hours ago, conclusion of the job)], fails_ = failed timed runs of the watching workflow."""
    def get(path):
        if "event=schedule&status=failure" in path:
            return {"workflow_runs": [{"created_at": (T0 - hours(k)).isoformat()} for k in fails_]}
        if path.startswith("workflows/"):
            return {"workflow_runs": [{"id": i, "created_at": (T0 - hours(k)).isoformat()} for i, (k, _) in enumerate(runs)]}
        return {"jobs": [{"name": "score", "conclusion": runs[int(path.split("/")[1])][1]}]}
    return get


F, S = "failure", "success"
ok(RW.failing_since("x.yml", "score", 24, T0, github([(1, F), (6, F), (12, F), (20, F)])) == (T0 - hours(20), 4), "every run of the day failed: said, with the first")
ok(RW.failing_since("x.yml", "score", 24, T0, github([(1, F), (6, S), (12, F), (20, F)])) is None, "... one of them worked: fine")
ok(RW.failing_since("x.yml", "score", 24, T0, github([(1, F), (2, F), (3, F)])) is None, "... only for three hours: not yet")
ok(RW.failing_since("x.yml", "score", 24, T0, github([(1, "cancelled"), (2, None), (20, F)])) is None, "cancelled runs say nothing")
ok(RW.told("x.yml", T0, github([], [100])) and not RW.told("x.yml", T0, github([], [165])), "told again after a week")

# ---------------------------------------------------------------- 4. starting the live scoreboard
for status, want in ((["completed", "in_progress"], False), (["completed", "pending"], False), (["completed"], True), ([], True)):
    calls = []

    def call(path, body=None):
        calls.append(path)
        return {"workflow_runs": [{"status": s} for s in status]} if path.startswith("runs") else {}
    ok(LW.wake(call, lambda m: None, lambda s: None) is want and ("dispatches" in calls) is want, f"live scoreboard with runs {status}: started = {want}")


def down_call(path, body=None):
    raise OSError("down")


ok(LW.wake(down_call, lambda m: None, lambda s: None) is False, "GitHub not answering: no start, no error")

# ---------------------------------------------------------------- 5. the workflow files
try:
    import yaml
except ImportError:
    yaml = None   # (GitHub's Python for the nightly has none: the files are read when this runs on a computer)
if yaml:
    W = {os.path.basename(p): yaml.safe_load(open(p, encoding="utf-8")) for p in glob.glob(os.path.join(ROOT, ".github", "workflows", "*.yml"))}
    on = lambda w: W[w].get("on") or W[w].get(True) or {}   # noqa: E731  (YAML reads the word "on" as true)
    for name, w in W.items():
        ids = set()
        for job, j in w["jobs"].items():
            # (or on each step that runs something: a job that runs into its own limit counts as cancelled, docs/BUILD_NOTES.md "The home programs")
            ran = [x for x in j.get("steps", []) if "run" in x]
            ok("timeout-minutes" in j or name == "live-score.yml" or ran and all("timeout-minutes" in x for x in ran), f"{name}, {job}: a time limit")
            for s in j["steps"]:
                ids.add(s.get("id"))
                if "run" in s:
                    r = subprocess.run(["bash", "-n"], input=s["run"], capture_output=True, text=True)
                    ok(r.returncode == 0, f"{name}, {job}: {s.get('name')}: {r.stderr[:200]}")
                    for f in re.findall(r"(?:python3?|node|bash)(?: -u)? (tools/[\w/]+\.\w+)", s["run"]):
                        ok(os.path.exists(os.path.join(ROOT, f)), f"{name} runs {f}, which isn't there")
        used = set(re.findall(r"steps\.(\w+)\.", json.dumps(w["jobs"])))
        ok(used <= ids, f"{name}: a step that isn't there is asked for ({used - ids})")
    ok("schedule" not in on("live-score.yml") and "schedule" in on("live-wake.yml"), "the timer starts live-wake.yml, never the scoreboard itself (its waiting starts were cancelled, 38 in twelve days)")
    j = W["refresh-data.yml"]["jobs"]
    ok(j["refresh"]["continue-on-error"] is True and j["verdict"]["needs"] == "refresh" and j["verdict"]["if"] == "always()" and "continue-on-error" not in j["verdict"], "the refresh never fails its run; the verdict can")
    ok(j["refresh"]["steps"][0]["with"]["ref"] == "main", "the refresh builds on main as it is now, not on the commit it was queued with")
    ok(j["refresh"]["steps"][-1]["if"] == "always()", "the notes are handed over whatever happened")
    # built and saved, but not on the site: noted, so nobody is told "the site's data is current" (GitHub's own rules for `if`)
    at = [i for i, x in enumerate(j["refresh"]["steps"]) if "didn't get onto the site" in x.get("run", "")]
    ok(len(at) == 1 and at[0] > max(i for i, x in enumerate(j["refresh"]["steps"]) if "deploy-pages" in x.get("uses", "")), "a refresh that didn't reach the site is noted, after the last try")
    for what, changed, tries, saved, want in (("deployed", "true", ["success", "skipped", "skipped"], "success", False), ("deployed the second time", "true", ["failure", "success", "skipped"], "success", False), ("the last time", "true", ["failure", "failure", "success"], "success", False),
                                              ("refused three times", "true", ["failure"] * 3, "success", True), ("the upload stopped before it", "true", ["skipped"] * 3, "success", True), ("nothing new", "false", ["skipped"] * 3, "success", False), ("saving it stopped", "", ["skipped"] * 3, "failure", True), ("the build stopped", "", ["skipped"] * 3, "skipped", False)):
        now = dict(zip(("steps.deployment.outcome", "steps.deployment_retry.outcome", "steps.deployment_last.outcome"), tries), **{"steps.commit.outputs.changed": changed, "steps.commit.outcome": saved, "always()": True})
        says = j["refresh"]["steps"][at[0]]["if"].replace("&&", " and ").replace("||", " or ") if at else "None"
        for k in sorted(now, key=len, reverse=True):
            says = says.replace(k, repr(now[k]))
        ok(eval(says, {"__builtins__": {}}) is want, f"a refresh whose data was {what}: {'noted' if want else 'nothing to note'}")
    note = re.search(r'publish "([^"]+)"', j["refresh"]["steps"][at[0]]["run"]).group(1) if at else ""
    ok(red(nights([{"p": {"publish": note}, "event": "push"}])[0]) == [0] and red(nights([{"p": {"publish": note}}])[0]) == [], "... told at once to the person who started it, not to anybody after one night")
    # the build step itself, with stand-ins for every program it starts: what tools/build_data.py says on its first and second try
    step = next(x["run"] for x in j["refresh"]["steps"] if x.get("id") == "build")
    for what, says, want, tries, noted in (
            ("a good night", ["ok 0"], 0, 1, ""), ("the NHL half there, then whole", ["x.IncompleteReport: 3 of 9 1", "ok 0"], 0, 2, ""),
            ("the NHL down", ["x.IncompleteReport: 3 of 9 1", "x.IncompleteReport: 4 of 9 1"], 1, 2, "IncompleteReport: 4 of 9"),
            ("a bug", ["KeyError: 'teams' 1"], 1, 1, "KeyError: 'teams'")):
        with tempfile.TemporaryDirectory() as tmp:
            os.makedirs(os.path.join(tmp, "bin"))
            for prog, body in {"timeout": 'while [ "${1#-}" != "$1" ]; do shift 2; done; shift; exec "$@"', "sleep": "exit 0", "node": 'echo "node $*" >> log', "git": "exit 0",
                               "python": 'echo "$*" >> log; case "$*" in *build_data*) n=$(grep -c build_data log); l=$(sed -n "${n}p" says); echo "${l% *}"; exit "${l##* }";; *nightly_health*) echo "$4" > noted;; *research/*) exit 1;; esac'}.items():
                with open(os.path.join(tmp, "bin", prog), "w") as f:
                    f.write("#!/bin/bash\n" + body + "\n")
                os.chmod(f.name, 0o755)
            with open(os.path.join(tmp, "says"), "w") as f:
                f.write("\n".join(says) + "\n")
            r = subprocess.run(["bash", "-e", "-c", step], cwd=tmp, env=dict(os.environ, PATH=os.path.join(tmp, "bin") + ":" + os.environ["PATH"]), capture_output=True, text=True)
            log = open(os.path.join(tmp, "log")).read()
            got = open(os.path.join(tmp, "noted")).read() if os.path.exists(os.path.join(tmp, "noted")) else ""
            ok(r.returncode == want and log.count("build_data") == tries and noted in got and bool(noted) == bool(got) and ("nhl_moves" in log) == (want == 0),
               f"the build step, {what}: exit {r.returncode}, {log.count('build_data')} tries, noted {got.strip()!r}; every other script failed and stopped nothing ({r.stderr[-200:]})")
    for w, job in (("alerts.yml", "alerts"), ("live-score.yml", "score")):
        ok(W[w]["jobs"][job].get("continue-on-error"), f"{w}: a failed run is made up for by the next one, no email")
        ok(any(re.search(rf"run_watch\.py {re.escape(w)} {job}\b", json.dumps(x)) for x in W.values()), f"... and somebody watches {w}")

    # what a person types into a job's form reaches a command as a variable, never as a piece of the command itself
    for w, d in W.items():
        typed = [x.get("name", "?") for j in d["jobs"].values() for x in j.get("steps", []) if re.search(r"\$\{\{[^}]*(inputs\.|github\.event\.|github\.head_ref)", str(x.get("run", "")))]
        ok(not typed, f"{w}: typed text stands inside the command of {typed}")
    push = [x for x in W["alerts.yml"]["jobs"]["alerts"]["steps"] if "tools/alerts.js" in str(x.get("run", ""))][0]
    for mode, args in (("", ""), ("weekly", "--force weekly"), ("x; echo ran $(echo ran)", "--force x; echo ran $(echo ran)")):
        r = subprocess.run(["bash", "-e", "-c", 'node() { shift; printf "%s" "$*"; }\n' + push["run"]], env=dict(os.environ, MODE=mode), capture_output=True, text=True)
        ok(r.stdout == args, f"alerts.yml, started with {mode!r}: the script gets {r.stdout!r}")

# ---------------------------------------------------------------- 6. nobody's address in a public log
import smtplib  # noqa: E402
import alerts_email as AE  # noqa: E402

said = AE.no_addresses(smtplib.SMTPRecipientsRefused({"some.one+x@example.com": (550, b"5.1.1 <some.one+x@example.com>: no such user")}))
ok("example.com" not in said and "some.one" not in said and "550" in said and "no such user" in said, f"a refused address isn't in the log, the reason is: {said}")
ok(AE.no_addresses(TimeoutError("timed out")) == "timed out", "an error without an address stays as it is")
src = open(os.path.join(ROOT, "tools", "alerts_email.py"), encoding="utf-8").read()
ok(not re.search(r"print\([^\n]*[ ,(]e[,)]", src.replace("no_addresses(e)", "")), "alerts_email.py prints no error with the addresses in it")

print(f"check_nightly: {n - fails}/{n} ok")
sys.exit(1 if fails else 0)
