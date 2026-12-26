"""The way live and back (tools/go_live.sh), rehearsed whole in small repositories made here: nothing leaves this computer.

    python tools/test/check_golive.py

What must hold: the script never pushes; the printed push is all or nothing (branch and tag, or both branches); when the
nightly job got to the live branch first, the push is refused, the live site is untouched and the documented steps (prepare,
score the histories again, push, switch, push: docs/GO_LIVE.md) work from there; histories made with the old formulas are pointed out; back keeps the nights since; and the new version can go live again. After the
switch (`after`, on copies of the real files): nothing that people use still points at the preview, twice changes nothing, and `back` undoes it.
"""
import hashlib
import os
import re
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
n = fails = 0


def ok(cond, msg):
    global n, fails
    n += 1
    if not cond:
        fails += 1
        print("FAIL", msg)


ENV = dict(os.environ, LIVE_BRANCH="live", PREVIEW_BRANCH="preview", GIT_CONFIG_GLOBAL="/dev/null", GIT_CONFIG_NOSYSTEM="1", GIT_EDITOR="true",
           GIT_AUTHOR_NAME="t", GIT_AUTHOR_EMAIL="t@example.com", GIT_COMMITTER_NAME="t", GIT_COMMITTER_EMAIL="t@example.com", TAG="mark")


def sh(cmd, cwd, **k):
    r = subprocess.run(["bash", "-c", cmd], cwd=cwd, env=dict(ENV, **k), capture_output=True, text=True)
    return r.returncode, (r.stdout + r.stderr).strip()


with tempfile.TemporaryDirectory() as tmp:
    me, job, hub = (os.path.join(tmp, x) for x in ("me", "job", "hub.git"))
    sh("git init -q --bare -b live hub.git && git clone -q hub.git job && git clone -q hub.git me", tmp)
    hist = lambda code: '{\n  "engine": "%s",\n  "dates": []\n}\n' % hashlib.sha1(code.encode()).hexdigest()[:10]   # noqa: E731  (what value_history.js writes: made with this engine.js)
    put = lambda where, f, text: (os.makedirs(os.path.dirname(os.path.join(where, f)), exist_ok=True), open(os.path.join(where, f), "w").write(text))   # noqa: E731
    for f, text in {"data/league.js": "night 1", "raw/2026-27/values/v.json": "[1]", "raw/2026-27/prospects/p.json": "[1]", "raw/2026-27/fantrax/snap.json": "1",
                    "tools/build_report.txt": "1", "tools/research/injuries.json": "1", "tools/research/depth.json": "1", "tools/research/wjc.json": "1",
                    "assets/app.js": "old code", "assets/js/engine.js": "old formulas", "config/league.json": '{"rawFolder": "raw/2026-27"}', "docs/x.md": "old",
                    "raw/2026-27/values/history.json": hist("old formulas"), "raw/2026-27/prospects/history.json": hist("old formulas"), "tools/assemble_site.sh": 'echo "${BUNDLE:-all}"', "tools/research/slot_history.py": "print('slots')",
                    "tools/model_breaks.js": "module.exports = [\n  { date: '2026-11-19', note: 'a' },\n];\n"}.items():
        put(job, f, text)
    STORY = "On staging: https://gavinpastreich.github.io/dynasty-puck/staging/"
    put(job, "docs/WORK_LOG.md", STORY)
    sh("git checkout -q -b live; git add -A; git commit -qm start; git push -q origin live; git checkout -q -b preview", job)
    # what `after` changes, as it is today: every document and set-up file that names the preview, and the two that it words anew
    OLD = r"gavinpastreich\.github\.io/dynasty-puck/staging|claude/happy-lamport-cxojhx"
    USED = subprocess.run(["git", "grep", "-lIE", OLD, "--", "docs/*.md", "tools/auction-server", "tools/guide", ".github", ":!docs/BUILD_NOTES.md", ":!docs/WORK_*"], cwd=ROOT, capture_output=True, text=True).stdout.split()
    done = "docs/AUCTION_TEST_NIGHT.md" not in USED   # (this checkout is from after the switch: its files say so already)
    for f in {*USED, "docs/README.md", "docs/COMMISSIONER.md", "tools/go_live.sh"}:
        with open(os.path.join(ROOT, f), encoding="utf-8") as h:
            put(job, f, h.read())
    put(job, "docs/new.md", "[Rooms on staging](https://gavinpastreich.github.io/dynasty-puck/staging/#/try-rooms)\n"); put(job, "CLAUDE.md", STORY)   # noqa: E702  (a document nobody told the script about; and the one it leaves alone)
    put(job, "assets/app.js", "new code"); put(job, "assets/new.js", "only in the new one"); put(job, "assets/js/engine.js", "new formulas"); put(job, "data/league.js", "preview night"); put(job, "tools/research/injuries.json", "p")   # noqa: E702
    sh("git add -A; git commit -qm new; git push -q origin preview; git checkout -q live", job)

    def night(k):
        """The nightly job saves its data on the live branch."""
        sh("git pull -q origin live", job)
        for f in ("data/league.js", "raw/2026-27/values/v.json", "raw/2026-27/fantrax/snap.json", "tools/research/injuries.json"):
            put(job, f, f"night {k}")
        return sh("git add -A; git commit -qm night; git push -q origin live", job)[0]
    go = lambda what, **k: sh(f"bash {ROOT}/tools/go_live.sh {what}", me, **k)   # noqa: E731
    hub_has = lambda b, f: sh(f"git show {b}:{f}", hub)[1]   # noqa: E731
    refs = lambda: sh("git for-each-ref", hub)[1]   # noqa: E731
    printed = lambda out: sh(re.findall(r"^  (git push .*)$", out, re.M)[-1], me)   # noqa: E731  (what the script says to type)
    night(2)
    sh("git fetch -q; git checkout -q live", me)

    points = lambda b: sorted(set(sh(f"git grep -lE '{OLD}' {b} -- . | sed 's/^[^:]*://'", hub)[1].split()))   # noqa: E731  (the files that name the preview)
    c, out = go("after")
    ok(c == 1 and "isn't live" in out, "after, before the switch: stops")
    r0 = refs()
    c, out = go("check")
    ok(c == 1 and "NOT   the preview branch has everything" in out, "check: says that prepare is still to do")
    # a document changed on both branches (December 25: five of them, the morning report and the commissioner's PDF among them): it stops, names it, and what it
    # says to type leads on. It said "then git commit", and the next prepare refused that very commit
    sh("git checkout -q preview; printf 'the preview says' > docs/x.md; git commit -qam p; git push -q origin preview; git checkout -q live; git pull -q origin live; printf 'the live site says' > docs/x.md; git commit -qam l; git push -q origin live", job)
    r0 = refs()
    c, out = go("prepare")
    ok(c == 1 and "docs/x.md" in out and "data/league.js" not in out and refs() == r0, f"prepare, one document changed on both sides: stops and names it ({out[-300:]})")
    c, out = sh("git checkout -q --theirs -- docs/x.md && " + re.findall(r"^  (git add .*)$", out, re.M)[-1].replace("tools/go_live.sh", f"{ROOT}/tools/go_live.sh"), me)
    ok(c == 0 and refs() == r0 and "Prepared" in out, f"... put together by hand, the line it gave goes on from there; still nothing is pushed ({out[-300:]})")
    ok(sh("cat docs/x.md data/league.js", me)[1] == "the live site saysnight 2", "... with the document as chosen and the live site's data")
    ok(printed(out)[0] == 0 and hub_has("preview", "data/league.js") == "night 2" and hub_has("preview", "assets/app.js") == "new code", "... the preview has its own code and the live site's data")
    c, chk = go("check")
    ok("rescore_staging.sh" in out and c == 1 and "NOT   the value history" in chk and "Ready" not in chk, f"the histories are the live site's now: prepare and check both say to score them again ({chk[-300:]})")

    def score():   # what tools/rescore_staging.sh does
        for f in ("values", "prospects"):
            put(me, f"raw/2026-27/{f}/history.json", hist("new formulas"))
        return sh("git commit -qam scored && git push -q origin preview", me)[0]
    c, sw = go("switch")
    ok(c == 1 and "old formulas" in sw and hub_has("live", "assets/app.js") == "old code", f"switch without scoring them: stops ({sw[-200:]})")
    c, out = score(), go("check")
    ok(c == 0 and out[0] == 0, f"check: ready ({out[1][-300:]})")
    r0 = refs()
    c, sw = go("switch")
    ok(c == 0 and refs() == r0 and "--atomic" in sw, f"switch: works, pushes nothing ({sw[-300:]})")
    night(3)   # the nightly job was faster
    r0 = refs()
    c, out = printed(sw)
    ok(c != 0 and refs() == r0 and hub_has("live", "assets/app.js") == "old code", "the nightly job got there first: the push is refused, tag and all, and the live site is untouched")
    c, out = go("prepare")
    ok(c == 0 and printed(out)[0] == 0 and go("switch")[0] == 1, f"... then prepare again, and score again before the switch ({out[-300:]})")
    score()
    c, sw = go("switch")
    ok(c == 0, f"... and switch again ({sw[-300:]})")
    if c == 0:
        c, out = printed(sw)
        ok(c == 0 and hub_has("live", "assets/app.js") == "new code" and hub_has("live", "data/league.js") == "night 3" and hub_has("mark", "assets/app.js") == "old code", f"the new site is live with the newest data, and the mark is the old one ({out[-300:]})")
        r0, was = refs(), points("live")
        c, af = go("after")
        left = sh("git grep -nI '[Oo]n staging' HEAD -- 'docs/2026-12-2*' docs/STAGING_REVIEW.md ':!docs/*-new-on-staging/*' | grep -v 'Your notes:'", me)[1]
        ok(c != 0 or not left, f"after: the papers for the owner say \"on the site\" ({left[:300]})")
        still = sh("git grep -nIE 'goes live on Saturday|once the new site is live, on Saturday' HEAD -- 'docs/2026-12-2*' docs/STAGING_REVIEW.md", me)[1]
        ok(c != 0 or not still, f"after: no paper for the owner announces the switch any more; words changed? tools/go_live.sh, after ({still[:400]})")
        ok(c == 0 and refs() == r0 and (done or "look yourself" not in af) and "Ready here" in af, f"after: works, finds every sentence it words anew, pushes nothing ({af[-600:]})" + (" - words changed? tools/go_live.sh, after)" if "look yourself" in af else ""))
        night(3.5)   # the nightly job was faster here too
        ok(printed(af)[0] != 0, "... refused when the nightly job got there first")
        c, af = go("after")
        ok(c == 0 and printed(af)[0] == 0, f"... and simply done again ({af[-300:]})")
        now = points("live")
        told = [f for f in now if not re.match(r"CLAUDE\.md|docs/(GO_LIVE|COMMISSIONER|STAGING_REVIEW|WORK_LOG|OVERNIGHT_PLAN|NEXT_TIME)\.md|docs/wip/|docs/2026-12-24-(decisions-for-you|new-site-and-auction/[14]-)|\.github/|tools/(go_live\.sh|guide/before_after\.js)", f)]
        ok("docs/new.md" in was and not told, f"nothing people use points at the preview any more ({told})")
        ok(hub_has("live", "docs/new.md") == "[Rooms on the site](https://gavinpastreich.github.io/dynasty-puck/#/try-rooms)" and hub_has("live", "docs/WORK_LOG.md") == STORY and hub_has("live", "CLAUDE.md") == STORY, "a link is called what it is now; the work log and CLAUDE.md stay")
        if not done:
            ok('BRANCH="${DP_BRANCH:-live}"\n' in hub_has("live", "tools/auction-server/deploy/setup-vps.sh") and "branches: [live, claude/happy-lamport-cxojhx]" in hub_has("live", ".github/workflows/site-checks.yml"), "the server's set-up takes the live branch, and a fix that goes straight to it is checked by GitHub")
            names = lambda b: set(re.findall(r"\]\(([^)]+)\)", hub_has(b, "docs/README.md")))   # noqa: E731
            ok(names("preview") <= names("live"), f"the list of documents still names every one of them ({names('preview') - names('live')})")
            ok("Does the new site go live?" not in hub_has("live", "docs/README.md") and "Nothing here is live yet" not in hub_has("live", "docs/2026-12-24-new-site-and-auction/README.md"), "no document asks for the yes that was given")
        r0 = refs()
        c, out = go("after")
        ok(c == 0 and refs() == r0 and "Nothing points" in out and "look yourself" not in out and sh("git status --porcelain", me)[1] == "", f"after, a second time: nothing left to do ({out[-300:]})")
        night(4)
        # a fix made straight on the live site, and no `prepare` since: it was in neither version afterwards, without a word (December 25's rehearsal)
        put(job, "assets/fix.js", "a fix"); sh("git add -A; git commit -qm 'A fix on the live site'; git push -q origin live", job)   # noqa: E702
        c, out = go("back")
        ok(c == 0 and "--atomic" in out, f"back: works ({out[-300:]})")
        ok(re.search(r"^    \w+ A fix on the live site$", out, re.M) and "night" not in out and "What pointed" not in out, f"... and names what only the live site has ({out[-600:]})")
        c, bk = 0, out
        night(5)
        ok(printed(bk)[0] != 0 and hub_has("live", "assets/app.js") == "new code" and hub_has("preview", "assets/new.js") == "only in the new one", "back, with the nightly job faster: refused whole")
        c, bk = go("back")
        ok(c == 0, f"... and back again ({bk[-300:]})")
        if c == 0:
            c, out = printed(bk)
            ok(c == 0 and hub_has("live", "assets/app.js") == "old code" and hub_has("live", "data/league.js") == "night 5" and "only in" not in hub_has("live", "assets/new.js"), f"the old site is back, tonight's data stays ({out[-300:]})")
            ok(hub_has("preview", "assets/app.js") == "new code", "... and the preview keeps the new version")
            c, out = sh(re.findall(r"^    (git switch .*)$", bk, re.M)[-1], me)
            ok(c == 0 and hub_has("preview", "assets/fix.js") == "a fix" and "a fix" not in hub_has("live", "assets/fix.js"), f"... and the line it gave brings the fix along ({out[-300:]})")
            ok("staging/#/try-rooms" in hub_has("live", "docs/new.md") and "look yourself" not in bk and points("preview") == was, "the documents name the preview again, where the new version is now")
            night(6)
            c, out = go("prepare")
            printed(out)
            score()
            c, sw = go("switch", TAG="mark2")
            ok(c == 0 and printed(sw)[0] == 0 and hub_has("live", "assets/new.js") == "only in the new one" and hub_has("live", "data/league.js") == "night 6", f"live a second time, with a new mark ({sw[-300:]})")
            c, af = go("after")
            ok(c == 0 and printed(af)[0] == 0 and "staging" not in hub_has("live", "docs/new.md"), f"... and after works again ({af[-300:]})")
            sh("git fetch -q && git switch -q preview && git merge -q --ff-only origin/preview; git merge -q --no-edit origin/live && git push -q origin preview", me)
            ok("staging" not in hub_has("preview", "docs/new.md"), "(work goes on: the preview has the live branch's commits)")
            c, bk = go("back", TAG="mark2")
            ok(c == 0 and printed(bk)[0] == 0 and points("preview") == was and hub_has("preview", "assets/app.js") == "new code" and hub_has("live", "assets/app.js") == "old code", f"back once more: also the preview's own files name the preview again ({bk[-300:]})")
            # a GitHub (or a proxy before it) that takes branches and no tags: the whole push is refused, main alone goes through, and back finds the old version by itself
            hook = os.path.join(hub, "hooks", "pre-receive")
            with open(hook, "w", encoding="utf-8") as h:
                h.write("#!/bin/sh\nwhile read a b r; do case $r in refs/tags/*) echo no tags here; exit 1;; esac; done\n")
            os.chmod(hook, 0o755)
            night(7)
            c, out = go("prepare")
            printed(out)
            score()
            c, sw = go("switch", TAG="mark3")
            r0 = refs()
            ok(c == 0 and printed(sw)[0] != 0 and refs() == r0, "no tags allowed: the push with the mark is refused whole")
            ok(sh("git push origin live", me)[0] == 0 and hub_has("live", "assets/app.js") == "new code", "... the live branch alone goes through")
            night(8)
            sh("git tag -d mark3", me)
            c, bk = go("back", TAG="mark3")
            ok(c == 0 and printed(bk)[0] == 0 and hub_has("live", "assets/app.js") == "old code" and hub_has("live", "data/league.js") == "night 8" and hub_has("preview", "assets/app.js") == "new code", f"... and the way back works without a mark ({bk[-300:]})")

# git diff keeps the index to itself until it has ended: a loop that reads from it and changes the index stopped with "index.lock: File exists", two times
# out of three, in the prepare of December 25's rehearsal (a small repository like the ones above is too quick to show it)
for f in ("go_live.sh", "rescore_staging.sh"):
    with open(os.path.join(ROOT, "tools", f), encoding="utf-8") as h:
        text = h.read()
        ok("--diff-filter=U |" not in text and "< <(git diff" not in text, f"{f}: the list of conflicts is read whole before anything is changed")

print(f"check_golive: {n - fails}/{n} ok")
sys.exit(1 if fails else 0)
