#!/usr/bin/env python3
"""Build the auction quick guide: three pages for the managers (the third is the room on a laptop), one for the commissioner. The same file goes to two places:
assets/Auction-Quick-Guide.pdf (on the site: the sign-in page, Auction rules and the group message of a test link to it) and
docs/AUCTION_QUICK_GUIDE.pdf (to find it on GitHub).

    python3 tools/guide/build_auction_guide.py                 screenshots and PDF
    python3 tools/guide/build_auction_guide.py --work DIR --no-shots     the text only, with the screenshots already in DIR

It runs shoot_auction.js (its own auction servers on throwaway folders; PORT=8961 by default, and the one after it), fills auction_guide.html with
the screenshots and with the rules as the room sets them up from config/league.json, and prints it with Chromium (pdf.js).
Needs: Pillow, Node 22 + Playwright (PW_PATH to point at it), and the Inter font (installed, or --font path/to/Inter.woff2).
"""
import argparse
import datetime as dt
import json
import os
import re
import shutil
import subprocess
import tempfile
from zoneinfo import ZoneInfo

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, "docs", "AUCTION_QUICK_GUIDE.pdf")
SITE = os.path.join(ROOT, "assets", "Auction-Quick-Guide.pdf")


def money(cents):
    x = cents / 100
    return f"${x:.1f}M" if round(x * 10) == x * 10 else f"${x:.2f}M"


def hours(secs):
    n, u = (secs / 3600, "hour") if secs >= 3600 else (secs / 60, "minute")
    return f"{n:g} {u}{'' if n == 1 else 's'}"


def clock(m):
    return "midnight" if m % 1440 == 0 else f"{(m // 60 - 1) % 12 + 1}:{m % 60:02d} {'AM' if m < 720 else 'PM'}"


def facts(s):
    # what the guide's sentences take for granted; a changed default stops the build instead of printing a wrong rule
    said = {"extMode": "least", "nomMode": "tokens", "tokenTo": "nominator", "reserve": True, "callsWho": "teams", "callsDef": "proj"}
    off = [k for k, v in said.items() if s[k] != v]
    if off:
        raise SystemExit("The room's defaults changed (%s): reword auction_guide.html first." % ", ".join(off))
    sl, b = s["sleep"], s["bands"]
    tz = "Eastern" if sl["tz"] == "America/New_York" else sl["tz"]
    sleep = f"<b>Overnight</b> ({clock(sl['from'])} to {clock(sl['to'])} {tz}) the clocks stop. " + ("Bids still count." if s["sleepBids"] else "No bids are taken.") if sl["on"] else "Clocks run day and night."
    rows = "".join(f"<tr><td>{money(x[0])} {'to under ' + money(b[i + 1][0]) if i + 1 < len(b) else 'and up'}</td><td>{x[2]}</td></tr>" for i, x in enumerate(b))
    return {"year": s["firstSeason"][:4], "season": s["firstSeason"], "min": money(s["minBid"]), "step": money(s["step"]), "noms": str(s["nomPerTeam"]), "open": hours(s["openSecs"]),
            "ext": hours(s["extSecs"]), "sleep": sleep, "bands": rows, "htd": str(s["htdPct"]), "floor": money(s["minSalary"]),
            "date": dt.datetime.now(ZoneInfo("America/New_York")).strftime("%B %-d, %Y")}   # (the league's day, as on the pictures: built in the evening it said tomorrow)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", help="folder for the screenshots and the filled page (default: a temporary one)")
    ap.add_argument("--no-shots", action="store_true", help="use the screenshots already in --work")
    ap.add_argument("--font", help="Inter as a .woff2, if it isn't installed")
    o = ap.parse_args()
    work = os.path.abspath(o.work or tempfile.mkdtemp(prefix="dp-auction-guide-"))
    shots, page = os.path.join(work, "shots"), os.path.join(work, "page")
    os.makedirs(os.path.join(page, "img"), exist_ok=True)
    if not o.no_shots:
        subprocess.run(["node", os.path.join(HERE, "shoot_auction.js"), shots], check=True)
    html = open(os.path.join(HERE, "auction_guide.html"), encoding="utf-8").read()
    for name in set(re.findall(r"\{\{img:(\w+)\}\}", html)):
        im = Image.open(os.path.join(shots, name + ".png")).convert("RGB")   # stops here if a screenshot is missing
        im.thumbnail((2000, 4000))   # (a laptop's whole screen: enough to zoom in to)
        im.save(os.path.join(page, "img", name + ".jpg"), "JPEG", quality=84, optimize=True)
        html = html.replace("{{img:%s}}" % name, "img/%s.jpg" % name)
    for k, v in facts(json.load(open(os.path.join(shots, "facts.json"), encoding="utf-8"))).items():
        html = html.replace("{{%s}}" % k, v)
    left = re.findall(r"\{\{.*?\}\}", html)
    if left:
        raise SystemExit("unfilled placeholders: %s" % left)
    if o.font:
        shutil.copy(o.font, os.path.join(page, "Inter-latin.woff2"))
    src = os.path.join(page, "guide.html")
    with open(src, "w", encoding="utf-8") as f:
        f.write(html)
    subprocess.run(["node", os.path.join(HERE, "pdf.js"), src, OUT], check=True)
    shutil.copyfile(OUT, SITE)
    print("wrote", OUT, "and", SITE, f"{os.path.getsize(OUT) / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
