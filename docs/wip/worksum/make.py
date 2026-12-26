"""Build docs/WORK_SUMMARY.md and .pdf (body.md) and docs/WORK_LOG.md (log.md, then every commit by date) in the main worktree.
   python3 make.py <main worktree>   (needs origin/main and origin/claude/happy-lamport-cxojhx fetched)"""
import os, subprocess, sys, datetime, html, re
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "py"))
import markdown

ROOT = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
SESSION = "session_01GsR8TeAcEeYd19WedzarbP"
PREV = "origin/claude/happy-lamport-cxojhx"


def git(*a):
    return subprocess.run(["git", "-C", ROOT] + list(a), capture_output=True, text=True, check=True).stdout


def rows(*a):
    out = []
    for line in git("log", "--format=%ad\t%s", "--date=short", "--reverse", *a).splitlines():
        d, s = line.split("\t", 1)
        out.append((d, s))
    return out


main = rows("origin/main", "--grep=" + SESSION)
prev = rows(PREV, "--not", "origin/main", "--no-merges")
now = datetime.datetime.now(datetime.timezone.utc)
updated = now.strftime("%b %-d, %Y, %H:%M UTC")

chi = now.astimezone(__import__("zoneinfo").ZoneInfo("America/Chicago")).strftime("%-I:%M %p")


nyc = now.astimezone(__import__("zoneinfo").ZoneInfo("America/New_York")).strftime("%-I:%M %p")


def text(name):   # one of the two sources, with its numbers filled in
    t = open(os.path.join(HERE, name)).read()
    return t.replace("{{UPDATED}}", updated).replace("{{NOWC}}", chi).replace("{{NOWE}}", nyc).replace("{{N_MAIN}}", str(len(main))).replace("{{N_PREV}}", str(len(prev)))


by = {}
for d, s in main:
    by.setdefault(d, [[], []])[0].append(s)
for d, s in prev:
    by.setdefault(d, [[], []])[1].append(s)
app = []
for d in sorted(by):
    day = datetime.date.fromisoformat(d).strftime("%a %b %-d, %Y")
    m, p = by[d]
    app.append("\n### " + day + "\n")
    if m:
        app.append("Live site (`main`), %d:\n" % len(m))
        app += ["- " + s.replace("|", "\\|") for s in m]
    if p:
        app.append("\nStaging only, %d:\n" % len(p))
        app += ["- " + s.replace("|", "\\|") for s in p]
LI = re.compile(r"^\s*(?:-|\d+\.) ")


def spaced(md):   # a blank line before a list that follows a sentence (Python-Markdown needs it; GitHub doesn't mind)
    out = []
    for line in md.split("\n"):
        if LI.match(line) and out and out[-1].strip() and not LI.match(out[-1]) and not out[-1].startswith(" ") and not out[-1].startswith("|"):
            out.append("")
        out.append(line)
    return "\n".join(out)


md = spaced(text("body.md").rstrip() + "\n")
open(os.path.join(ROOT, "docs", "WORK_LOG.md"), "w").write(spaced(text("log.md").rstrip() + "\n" + "\n".join(app) + "\n"))   # the history: no PDF of it
open(os.path.join(ROOT, "docs", "WORK_SUMMARY.md"), "w").write(md)

# Python-Markdown nests lists at 4 spaces: double the leading spaces for the PDF
h = markdown.markdown("\n".join(re.sub(r"^( +)", lambda m: m.group(1) * 2, l) for l in md.split("\n")), extensions=["tables", "sane_lists"])
css = """
@page { size: Letter; margin: 0.55in 0.6in; }
body { font: 10.5pt/1.42 -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: #1b1f24; }
h1 { font-size: 20pt; margin: 0 0 6pt; color: #0b3d61; }
h2 { font-size: 14pt; margin: 16pt 0 5pt; color: #0b3d61; border-bottom: 1.5px solid #c9d6e2; padding-bottom: 2pt; break-after: avoid; }
h3 { font-size: 11.5pt; margin: 11pt 0 3pt; break-after: avoid; }
p { margin: 4pt 0; }
ul { margin: 3pt 0 5pt; padding-left: 16pt; } li { margin: 1.5pt 0; }
table { border-collapse: collapse; width: 100%; margin: 5pt 0 8pt; font-size: 9.5pt; }
th, td { border: 1px solid #c9d6e2; padding: 3pt 5pt; vertical-align: top; text-align: left; }
th { background: #eaf1f7; }
tr { break-inside: avoid; }
code { font: 9pt Menlo, Consolas, monospace; background: #f1f4f7; padding: 0 2pt; border-radius: 2px; }
a { color: #0b5394; text-decoration: none; }
"""
h = h.replace('<h2>In one minute</h2>', '<h2 class="pg">In one minute</h2>')   # page one is the report
css += ".pg { break-before: page; }"
h = re.sub(r'href="(?!https?:|#|mailto:)([^"]+)"', r'href="https://github.com/gavinpastreich/dynasty-puck/blob/main/docs/\1"', h)   # in the PDF a link to a file beside it needs its address
page = "<!doctype html><html><head><meta charset='utf-8'><title>Dynasty Puck: work summary</title><style>" + css + "</style></head><body>" + h + "</body></html>"
tmp = os.path.join(HERE, "summary.html")
open(tmp, "w").write(page)
subprocess.run(["node", os.path.join(ROOT, "tools", "guide", "pdf.js"), tmp, os.path.join(ROOT, "docs", "WORK_SUMMARY.pdf")], check=True)
print("main", len(main), "staging-only", len(prev), "updated", updated)
