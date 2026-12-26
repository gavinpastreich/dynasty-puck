#!/usr/bin/env python3
"""Build the league's guide for its managers (assets/Dynasty-Puck-HQ-Guide.pdf): eight tall pages that read on a phone and
print on Letter, by what somebody wants to do, not by page of the site.

    python3 tools/guide/build_guide.py                 pictures and PDF (about two minutes)
    python3 tools/guide/build_guide.py --work DIR --no-shots     the text only, with the pictures already in DIR
    python3 tools/guide/build_guide.py --out FILE.pdf --draft    try it out: a link or a button that isn't there is only said

It runs shoot.js on this checkout, fills guide.html with the pictures, the rules and the dates as the site itself has them
(facts.json, from config/league.json and the Fantrax schedule), and prints it with Chromium (pdf.js). In guide.html:
    {{go:pickup}}                   the way there in the menu ("This Week, Free Agents, For next week") as a link, in the site's own words
    {{go:cap?view=tools|A button}}  the same, and then a button on that page
    [[weekly|The Weekly]]           a link in a sentence; the build stops if the site calls that page something else
"Before and now" (page 7) needs the site before the new menu: --old REF, by default the tag before-new-site (docs/GO_LIVE.md),
or main as long as that isn't the new site yet.
Needs: Pillow, segno, Node 22 + Playwright (PW_PATH to point at it), and the Inter font (installed, or --font path/to/Inter.woff2).
"""
import argparse
import datetime as dt
import html as H
import json
import os
import re
import shutil
import subprocess
import tempfile

import segno
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, "assets", "Dynasty-Puck-HQ-Guide.pdf")
SITE = "https://gavinpastreich.github.io/dynasty-puck/"


def m(x):
    return f"${x:.2f}M" if round(x * 100) % 10 else f"${x:.1f}M" if x % 1 else f"${x:.0f}M"


def day(s, year=False):
    d = dt.date.fromisoformat(s[:10])
    return d.strftime("%a, %b ") + str(d.day) + (f", {d.year}" if year else "")


def clock(s):
    t = dt.datetime.fromisoformat(s)
    return f"{(t.hour - 1) % 12 + 1}:{t.minute:02d} {'AM' if t.hour < 12 else 'PM'} ET"


def rules(f):
    r, L, b = f["rules"], f["rules"]["lineup"], f["bands"]
    pct = lambda x: f"{round(x * 100)}%"
    lst = lambda L: " ".join(f'<span class="nb">{x}{" ·" if i + 1 < len(L) else ""}</span>' for i, x in enumerate(L))   # a line never starts with a dot
    bands = "<br>".join([f"{m(x[0])}{' to under ' + m(b[i + 1][0]) if i + 1 < len(b) else ' and up'}: {x[2]} year{'s' if x[2] > 1 else ''}" for i, x in enumerate(b)])
    menu = lst([f"{y} years {m(a)}" for y, a in sorted(r["elcMenu"].items(), key=lambda x: int(x[0]))])
    prem, hi = r["rfaPrem"][1], r["rfaPrem"][-1]
    first_hi = r["rfaPrem"].index(hi) + 1
    po, wk = f["playoffs"], f["weeks"]
    rows = [
        ("Scoring", "15 categories a week, head to head. Skaters: Pt-D, G, A, 2G+A, PIM, SOG, STP, Hit, Blk, Tk, Cor. Goalies: W, GAA, SV%, SHO. The standings add up every category won, lost and tied."),
        ("Lineup", f"{L['F']} forwards, {L['D']} defensemen, {L['G']} goalies and {L['bench']} on the bench, locked for the week. A team with fewer than {r['goalieMinGP']} goalie games loses {f['gmin']}."),
        ("Salary cap", " · ".join(f"{s}: {m(c)}" for s, c in f["caps"]) + " (the last one projected). Players in IR and Minors slots don't count this season."),
        ("Prospects (MNR)", f"$0, and they can play. At {r['gradSkater']} career NHL games ({r['gradGoalie']} for goalies) a prospect graduates: he stays at $0 for that season, then needs an entry-level deal."),
        ("Entry-level (ELC)", f"{m(r['elcSalary'])} a season for 1 or 2 years. When it's up: {menu}, or one more year at {m(r['elcExt'])}, then the auction."),
        ("Re-signing (RFA)", f"Under {r['rfaAge']} on June 30: 2 to 6 years at {prem:g} times his price, {hi:g} times for {first_hi} years or more. {r['rfaAge']} or older: the auction. A player won at the auction goes back to it when his deal ends; only deals from the {min(r['bands'])} auction can be re-signed, by a table on the site under Rules & Methods."),
        ("Auction", f"The winning bid sets the years. <br>{bands}"),
        ("Hometown discount", f"{pct(r['htdPct'])} off the winning bid for the team that had him from the trade deadline until he became a free agent. The full bid still sets the years."),
        ("Dropping a player", f"{pct(r['deadCapPct'])} of his salary stays on your cap for every season he had left. Nothing for a player signed as a free agent during the season."),
        ("Playoffs", f"{po['teams']} teams, no byes. The division winners are seeds 1 and 2, everybody else goes by record."),
    ]
    reg = [w for w in wk if not w["po"]]
    pos = [w for w in wk if w["po"]]
    dates = [("Regular season", f"{day(wk[0]['start'])} to {day(reg[-1]['end'], True)}, {len(reg)} weeks" + "".join(f" (week {w['n']} lasts two)" for w in reg if w["days"] > 8)),
             ("Trade deadline", f"{day(r['tradeDeadline'], True)}, {clock(r['tradeDeadline'])}"),
             ("Playoffs", f"{day(pos[0]['start'])} to {day(pos[-1]['end'], True)}, {len(pos)} rounds")]
    return tr(rows), tr(dates)


def tr(L):
    return "".join(f"<tr><td>{a}</td><td>{b}</td></tr>" for a, b in L)


def moved(L):
    """Every old name and where that page is now (L: [old name, new name, gone], as on Start Here)."""
    L = [(a, b.split(":")[0], away) for a, b, away in L]   # "Schedule: goalies" is a button of Schedule
    rows = [f"<p>{H.escape(a)} <b>{H.escape(b)}</b></p>" for a, b, away in sorted(L) if not away and a not in b and b not in a]
    gone = [H.escape(a) for a, b, away in sorted(L) if away]
    return f'<div class="went">{"".join(rows)}</div>' + (f'<p class="pc">Gone: {", ".join(gone)}. A link to one of them opens the closest page.</p>' if gone else "")


def old_site(ref, to):
    """The files of the site before the new menu, out of the repository, for the "before" pictures."""
    for r in [ref] if ref else ["before-new-site", "origin/main"]:
        if subprocess.run(["git", "-C", ROOT, "rev-parse", "--verify", "-q", r + "^{commit}"], stdout=subprocess.DEVNULL).returncode == 0:
            break
    else:
        raise SystemExit("no copy of the old site here (git fetch --tags), or name one with --old")
    os.makedirs(to, exist_ok=True)
    tar = subprocess.run(["git", "-C", ROOT, "archive", r, "index.html", "assets", "data", "config"], check=True, stdout=subprocess.PIPE).stdout
    subprocess.run(["tar", "-x", "-C", to], input=tar, check=True)
    return to


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", help="folder for the screenshots and the filled page (default: a temporary one)")
    ap.add_argument("--no-shots", action="store_true", help="use the screenshots already in --work")
    ap.add_argument("--old", help="the commit, branch or tag with the site before the new menu")
    ap.add_argument("--draft", action="store_true", help="say what is missing instead of stopping")
    ap.add_argument("--out", default=OUT, help="where the PDF goes")
    ap.add_argument("--font", help="Inter as a .woff2, if it isn't installed")
    o = ap.parse_args()
    work = os.path.abspath(o.work or tempfile.mkdtemp(prefix="dp-guide-"))
    shots, page = os.path.join(work, "shots"), os.path.join(work, "page")
    os.makedirs(os.path.join(page, "img"), exist_ok=True)
    if not o.no_shots:
        cmd = ["node", os.path.join(HERE, "shoot.js"), shots, "--old=" + old_site(o.old, os.path.join(work, "old"))]
        subprocess.run(cmd + (["--draft"] if o.draft else []), check=True)
    html = open(os.path.join(HERE, "guide.html"), encoding="utf-8").read()
    for name in set(re.findall(r"\{\{img:(\w+)\}\}", html)):
        im = Image.open(os.path.join(shots, name + ".png")).convert("RGB")   # stops here if a screenshot is missing
        im = im.resize((900, round(im.height * 900 / im.width)), Image.LANCZOS) if im.width > 900 else im   # 300 dots an inch in the PDF
        im.save(os.path.join(page, "img", name + ".jpg"), "JPEG", quality=84, optimize=True)
        html = html.replace("{{img:%s}}" % name, "img/%s.jpg" % name)
    segno.make(SITE, error="m").save(os.path.join(page, "qr.svg"), scale=6, border=1, dark="#0d1117")
    f = json.load(open(os.path.join(shots, "facts.json"), encoding="utf-8"))
    table, dates = rules(f)
    r = f["rules"]
    fill = {"season": f["season"], "summer": f"summer {f['y0'] + 1}", "site": SITE, "qr": "qr.svg", "rules": table, "dates": dates, "moved": moved(f["moved"]),
            "date": dt.date.today().strftime("%B %-d, %Y"), "gmingp": str(r["goalieMinGP"]), "gmin": f["gmin"], "dead": f"{round(r['deadCapPct'] * 100)}%",
            "grad": str(r["gradSkater"]), "gradg": str(r["gradGoalie"]), "elc": m(r["elcSalary"]), "deadline": f"{day(r['tradeDeadline'], True)}, {clock(r['tradeDeadline'])}",
            "menuold": str(f.get("menuOld", "?")), "menunew": str(f["menu"]), "practice": SITE + "#/auction-setup?practice=1", "auctionpdf": SITE + "assets/Auction-Quick-Guide.pdf"}
    for k, v in fill.items():
        html = html.replace("{{%s}}" % k, v)

    def miss(s):
        if not o.draft:
            raise SystemExit(s + ": reword guide.html")
        print("  !", s)

    def go(x):
        w = f["where"].get(x[1])
        if not w:
            miss(f"the site has no page at #/{x[1]}")
            w = ["?", x[1]]
        way = [y for i, y in enumerate(w) if not i or y != w[i - 1]] + ([x[2]] if x[2] else [])   # (Prospects is a section and a page)
        return f'<a class="at" href="{SITE}#/{H.escape(x[1])}">' + " <em>›</em> ".join(f"<span>{H.escape(y)}</span>" for y in way) + "</a>"

    def link(x):
        if x[2] not in f["names"].get(x[1], []):
            miss(f"the site has no page called {x[2]} at #/{x[1]}")
        return f'<a href="{SITE}#/{H.escape(x[1])}">{H.escape(x[2])}</a>'
    html = re.sub(r"\{\{go:([^|}]+)(?:\|([^}]+))?\}\}", go, html)
    html = re.sub(r"\[\[([^|\]]+)\|([^\]]+)\]\]", link, html)
    left = re.findall(r"\{\{.*?\}\}", html)
    if left:
        raise SystemExit("unfilled placeholders: %s" % left)
    if o.font:
        shutil.copy(o.font, os.path.join(page, "Inter-latin.woff2"))
    src = os.path.join(page, "guide.html")
    with open(src, "w", encoding="utf-8") as fh:
        fh.write(html)
    subprocess.run(["node", os.path.join(HERE, "pdf.js"), src, os.path.abspath(o.out)], check=True)
    print("wrote", o.out, f"{os.path.getsize(o.out) / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
