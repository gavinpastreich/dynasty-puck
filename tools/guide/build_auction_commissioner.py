#!/usr/bin/env python3
"""Build docs/AUCTION_FOR_THE_COMMISSIONER.pdf: six pages for the league's commissioner to try the auction room alone, and
the rule questions with boxes to tick.

    python3 tools/guide/build_auction_commissioner.py                   pictures and PDF (about 6 minutes: it plays the PDF's steps)
    python3 tools/guide/build_auction_commissioner.py --work DIR --no-shots     the text only, with the pictures already in DIR

It runs shoot_commissioner.js (every step of the PDF on a phone-size screen, stops if one doesn't work), fills
auction_commissioner.html with the pictures and with the rules as the room would set them up from config/league.json, and
prints it with Chromium (pdf.js). Needs what build_auction_guide.py needs. PORT=8963 by default.
"""
import argparse
import datetime as dt
import json
import os
import re
import shutil
import subprocess
import tempfile

from PIL import Image

from build_auction_guide import HERE, ROOT, clock, hours, money
from build_auction_guide import facts as guide_facts

OUT = os.path.join(ROOT, "docs", "AUCTION_FOR_THE_COMMISSIONER.pdf")
LINK = "https://gavinpastreich.github.io/dynasty-puck/staging/#/auction-setup?practice=1"
if os.environ.get("DP_LIVE"):   # DP_LIVE=1: with the live site's address, before the new version is there
    LINK = LINK.replace("/staging/", "/")
ROOMS = LINK.split("#")[0] + "#/try-rooms?all=1"   # "Rooms to try": page 4


def facts(s):
    d = guide_facts(s)   # (stops when a default behind the quick guide's sentences has changed)
    # the answers in bold on pages 5 and 6 that no number is filled in for
    said = {"futureCap": "warn", "wonRfa": False, "sleepBids": True, "maxBid": 0, "stepTiers": [], "outbid": "same", "maxLots": 0}
    off = [k for k, v in said.items() if s[k] != v]
    if off or not s["sleep"]["on"]:
        raise SystemExit("The room's defaults changed (%s): reword pages 5 and 6 of auction_commissioner.html first." % (", ".join(off) or "sleep"))
    sl, b = s["sleep"], s["bands"]
    # the auctions so far: the first one, whose players are RFAs after it, and the last one (config/league.json, auctionBands)
    cfg = json.load(open(os.path.join(ROOT, "config", "league.json"), encoding="utf-8"))
    held = sorted(y for y in cfg["auctionBands"] if y.isdigit() and int(y) < int(d["year"]))
    if len(held) != 2:
        raise SystemExit("Auctions held: %s. Page 5's question 2 compares the first two: reword it first." % ", ".join(held))
    # decision 21: what one of these players costs at every length, by both price lists of config/league.json
    rules = cfg["initialAuctionRfa"]
    prices = lambda k: "".join(f"<td>{money(round((m * s['rfa21']['salary'] + a) * 100))}</td>" for a, m in zip(rules[k]["base"], rules[k]["mult"]))
    tz = "Eastern" if sl["tz"] == "America/New_York" else sl["tz"]
    spell = lambda u: "".join(f'<span class="nb">{x}</span><wbr>' for x in re.findall(r"[^/#?]*[/#]|[?]?[^/#?]+", u.replace("https://", "")))
    d.update(link=LINK, linktext=spell(LINK), roomslink=ROOMS, roomstext=spell(ROOMS), Rooms={11: "Eleven", 12: "Twelve", 13: "Thirteen", 14: "Fourteen", 15: "Fifteen"}[s["rooms"]], band1=money(b[0][0]), bandtop=money(b[-1][0]), topyears=f"{b[-1][2]} years",
             popen=hours(s["practice"][0]), pext=f"{s['practice'][1]} seconds",
             auction1=held[0], auction2=held[1], rfamore=str(len(s["rfa21"]["names"]) - 3),
             rfaname=s["rfa21"]["n"], rfasalary=money(s["rfa21"]["salary"] * 100), rfayears="".join(f"<td>{i} year{'s' if i > 1 else ''}</td>" for i in range(1, 7)),
             rfaformula=prices("formula"), rfatab=prices("sheet2027Tab"),
             sleepsay=f"yes, {clock(sl['from'])} to {clock(sl['to'])} {tz}".replace(":00", ""))
    return d


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", help="folder for the pictures and the filled page (default: a temporary one)")
    ap.add_argument("--no-shots", action="store_true", help="use the pictures already in --work")
    ap.add_argument("--font", help="Inter as a .woff2, if it isn't installed")
    o = ap.parse_args()
    work = os.path.abspath(o.work or tempfile.mkdtemp(prefix="dp-commissioner-"))
    shots, page = os.path.join(work, "shots"), os.path.join(work, "page")
    os.makedirs(os.path.join(page, "img"), exist_ok=True)
    if not o.no_shots:
        subprocess.run(["node", os.path.join(HERE, "shoot_commissioner.js"), shots, "--only=phone"], check=True)
    html = open(os.path.join(HERE, "auction_commissioner.html"), encoding="utf-8").read()
    for name in set(re.findall(r"\{\{img:(\w+)\}\}", html)):
        im = Image.open(os.path.join(shots, name + ".png")).convert("RGB")   # stops here if a picture is missing
        im.save(os.path.join(page, "img", name + ".jpg"), "JPEG", quality=84, optimize=True)
        html = html.replace("{{img:%s}}" % name, "img/%s.jpg" % name)
    html = html.replace("{{qr}}", open(os.path.join(shots, "qr.svg"), encoding="utf-8").read())
    for k, v in facts(json.load(open(os.path.join(shots, "facts.json"), encoding="utf-8"))).items():
        html = html.replace("{{%s}}" % k, v)
    left = re.findall(r"\{\{.*?\}\}", html)
    if left:
        raise SystemExit("unfilled placeholders: %s" % left)
    if o.font:
        shutil.copy(o.font, os.path.join(page, "Inter-latin.woff2"))
    src = os.path.join(page, "commissioner.html")
    with open(src, "w", encoding="utf-8") as f:
        f.write(html)
    subprocess.run(["node", os.path.join(HERE, "pdf.js"), src, OUT], check=True)
    print("wrote", OUT, f"{os.path.getsize(OUT) / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
