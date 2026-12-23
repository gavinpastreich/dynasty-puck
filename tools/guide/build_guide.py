#!/usr/bin/env python3
"""Build the league guide (assets/Dynasty-Puck-HQ-Guide.pdf): seven tall pages that read on a phone and print on Letter.

    python3 tools/guide/build_guide.py                 screenshots and PDF (about a minute)
    python3 tools/guide/build_guide.py --work DIR --no-shots     the text only, with the screenshots already in DIR

It runs shoot.js on this checkout, fills guide.html with the pictures, the rules and the dates as the site itself has them
(facts.json, from config/league.json and the Fantrax schedule), and prints it with Chromium (pdf.js).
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
        ("Re-signing (RFA)", f"Under {r['rfaAge']} on June 30: 2 to 6 years at {prem:g} times his price, {hi:g} times for {first_hi} years or more. {r['rfaAge']} or older: the auction. Deals that began at the auction have their own table, on the Rules page."),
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
    tr = lambda L: "".join(f"<tr><td>{a}</td><td>{b}</td></tr>" for a, b in L)
    return tr(rows), tr(dates)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", help="folder for the screenshots and the filled page (default: a temporary one)")
    ap.add_argument("--no-shots", action="store_true", help="use the screenshots already in --work")
    ap.add_argument("--font", help="Inter as a .woff2, if it isn't installed")
    o = ap.parse_args()
    work = os.path.abspath(o.work or tempfile.mkdtemp(prefix="dp-guide-"))
    shots, page = os.path.join(work, "shots"), os.path.join(work, "page")
    os.makedirs(os.path.join(page, "img"), exist_ok=True)
    if not o.no_shots:
        subprocess.run(["node", os.path.join(HERE, "shoot.js"), shots], check=True)
    html = open(os.path.join(HERE, "guide.html"), encoding="utf-8").read()
    for name in set(re.findall(r"\{\{img:(\w+)\}\}", html)):
        im = Image.open(os.path.join(shots, name + ".png")).convert("RGB")   # stops here if a screenshot is missing
        im.save(os.path.join(page, "img", name + ".jpg"), "JPEG", quality=84, optimize=True)
        html = html.replace("{{img:%s}}" % name, "img/%s.jpg" % name)
    segno.make(SITE, error="m").save(os.path.join(page, "qr.svg"), scale=6, border=1, dark="#0d1117")
    f = json.load(open(os.path.join(shots, "facts.json"), encoding="utf-8"))
    table, dates = rules(f)
    rows = [f"<tr><td>{H.escape(a)}</td><td>{H.escape(b)}</td></tr>" for a, b, put_away in f["moved"]]
    half = (len(rows) + 1) // 2
    moved = "".join(f'<table class="g">{"".join(x)}</table>' for x in (rows[:half], rows[half:]))
    fill = {"season": f["season"], "summer": f"summer {f['y0'] + 1}", "site": SITE, "qr": "qr.svg", "rules": table, "dates": dates, "moved": moved, "date": dt.date.today().strftime("%B %-d, %Y")}
    for k, v in fill.items():
        html = html.replace("{{%s}}" % k, v)
    def link(x):
        route, name = x[1], x[2]
        if name not in f["names"].get(route.split("?")[0], []):
            raise SystemExit(f"the site has no page called {name} at #/{route}: reword guide.html")
        return f'<a class="n" href="{SITE}#/{route}">{H.escape(name)}</a>'
    html = re.sub(r"\[\[([^|\]]+)\|([^\]]+)\]\]", link, html)
    left = re.findall(r"\{\{.*?\}\}", html)
    if left:
        raise SystemExit("unfilled placeholders: %s" % left)
    if o.font:
        shutil.copy(o.font, os.path.join(page, "Inter-latin.woff2"))
    src = os.path.join(page, "guide.html")
    with open(src, "w", encoding="utf-8") as fh:
        fh.write(html)
    subprocess.run(["node", os.path.join(HERE, "pdf.js"), src, OUT], check=True)
    print("wrote", OUT, f"{os.path.getsize(OUT) / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
