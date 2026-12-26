#!/usr/bin/env python3
"""The owner's folder on GitHub: today's documents in one place, with dates (asked for on December 24, 2026: "Make the folder titled something
that points to these recent changes so I can find it easily and have dates and such available").

    python3 docs/wip/worksum/folder.py <checkout of the preview branch> <checkout of main>

Copies the documents below from the preview checkout to docs/<NAME>/ in the main checkout and writes the index. Run it again when one of them changes:
the dates are the last commit of each."""
import os, re, shutil, subprocess, sys
from datetime import datetime
from zoneinfo import ZoneInfo

NEW, MAIN = sys.argv[1:3]
NAME = "2026-12-24-new-site-and-auction"
BLOB = "https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/"
# (file in the new version, its name in the folder, what it is, for whom)
SITE = [("docs/STAGING_REVIEW.md", "1-whats-changing-START-HERE.md", "What goes and what's new", "You"),
        ("docs/BEFORE_AND_AFTER.pdf", "2-old-and-new-side-by-side.pdf", "Pictures of the live site next to the new one", "You"),
        ("docs/MODEL_CHANGES.pdf", "3-model-changes.pdf", "The eight changes to player values and odds, and who moves", "You"),
        ("docs/GO_LIVE.md", "4-going-live-steps.md", "How the switch is done and undone, and a message for the league chat", "You, and Claude on the day"),
        ("assets/Dynasty-Puck-HQ-Guide.pdf", "5-guide-for-the-league.pdf", "The new site explained", "The league, **once it's live**")]
ROOM = [("docs/AUCTION_FOR_THE_COMMISSIONER.pdf", "6-auction-for-the-commissioner.pdf", "What the auction room does, a 15-minute try-out, and the rule questions to tick. Its links open the live site: send it once the new version is there", "The league commissioner"),
        ("docs/AUCTION_HOSTING_OPTIONS.pdf", "7-auction-where-it-could-run.pdf", "Your own PC, a rented server and the others: cost and catch", "Anyone who might help run it"),
        ("docs/AUCTION_TEST_NIGHT.md", "8-auction-test-night.md", "How to hold a practice auction with a few managers", "You, later"),
        ("docs/AUCTION_QUICK_GUIDE.pdf", "9-auction-guide-for-managers.pdf", "How to bid", "The league, **before the auction**")]

out = os.path.join(MAIN, "docs", NAME)
shutil.rmtree(out, ignore_errors=True)
os.makedirs(out)
tz = ZoneInfo("America/Chicago")
day = lambda f: datetime.fromtimestamp(int(subprocess.check_output(["git", "-C", NEW, "log", "-1", "--format=%ct", "--", f])), tz)
say = lambda d: d.strftime("%b %-d, %Y, %-I:%M %p")


def copy(src, name):
    if not src.endswith(".md"):
        return shutil.copy(os.path.join(NEW, src), os.path.join(out, name))
    text, here = open(os.path.join(NEW, src), encoding="utf-8").read(), dict({s: n for s, n, *_ in SITE + ROOM}, **{"docs/MODEL_CHANGES.md": "3-model-changes.pdf"})

    def link(m):
        to, mark = (m[1].split("#") + [""])[:2]
        if re.match(r"[a-z]+:", m[1]) or not to:
            return m[0]
        full = os.path.normpath(os.path.join(os.path.dirname(src), to))
        return "](%s)" % (here.get(full, BLOB + full) + ("#" + mark if mark else ""))
    open(os.path.join(out, name), "w", encoding="utf-8").write(re.sub(r"\]\(([^)\s]+)\)", link, text))


def rows(which):
    t = "| Open this | What it is | Who it's for | Last changed (Central) |\n|---|---|---|---|\n"
    for src, name, what, who in which:
        copy(src, name)
        t += f"| [{name}]({name}) | {what} | {who} | {say(day(src))} |\n"
    return t


text = f"""# New site and auction: the documents of December 24, 2026

Everything about the new version of the site (staging) and the 2027 auction room, in one place. **Nothing here is live yet**, except the World Juniors card, which went on the live site on December 24.

- **Try the new site:** [gavinpastreich.github.io/dynasty-puck/staging](https://gavinpastreich.github.io/dynasty-puck/staging/)
- **It goes live on Saturday, December 26, mid-morning Central.** You don't have to do anything for that.

## The new site

{rows(SITE)}
## The auction

{rows(ROOM)}
## Everything that was done

- [WORK_SUMMARY.pdf](../WORK_SUMMARY.pdf): the latest report, on its first page.
- [WORK_LOG.md](../WORK_LOG.md): every change since September, by date (the newest at the end of each list).

*Copies made {say(datetime.now(tz))} Central.*
"""
open(os.path.join(out, "README.md"), "w", encoding="utf-8").write(text)
print(out, len(os.listdir(out)), "files", sum(os.path.getsize(os.path.join(out, f)) for f in os.listdir(out)) // 1024, "KB")
