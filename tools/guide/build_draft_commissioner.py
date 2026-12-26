#!/usr/bin/env python3
"""Build docs/DRAFT_FOR_THE_COMMISSIONER.pdf: four letter pages for the league's commissioner to try the draft room, alone and with two or
three others, and the questions for the league with room for the answers.

    python3 tools/guide/build_draft_commissioner.py                   pictures and PDF (about 3 minutes: it plays the paper's steps)
    python3 tools/guide/build_draft_commissioner.py --work DIR --no-shots     the text only, with the pictures already in DIR

It runs shoot_draft.js (every step of the paper, stops if one doesn't work), fills draft_commissioner.html with the pictures and prints it
with Chromium (pdf.js). Needs what build_auction_guide.py needs. PORT=8967 by default, and the one after it.
The link is the test site's until the room is on the live one: go_live.sh changes it here, then the paper has to be built once more.
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import tempfile

from PIL import Image

from build_auction_guide import HERE, ROOT, dt, ZoneInfo

OUT = os.path.join(ROOT, "docs", "DRAFT_FOR_THE_COMMISSIONER.pdf")
LINK = "https://gavinpastreich.github.io/dynasty-puck/staging/#/draft-room"
# what the paper says the room does today ("Now: ..." on page 4 and the sentences of pages 1 to 3)
SAID = {"clock": 0, "ahead": True, "takeBack": True, "offerOk": True, "tell": 86400, "still": 3600, "rounds": 3, "sameOrder": True, "teams": 14}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", help="folder for the pictures and the filled page (default: a temporary one)")
    ap.add_argument("--no-shots", action="store_true", help="use the pictures already in --work")
    ap.add_argument("--font", help="Inter as a .woff2, if it isn't installed")
    o = ap.parse_args()
    work = os.path.abspath(o.work or tempfile.mkdtemp(prefix="dp-draft-paper-"))
    shots, page = os.path.join(work, "shots"), os.path.join(work, "page")
    os.makedirs(os.path.join(page, "img"), exist_ok=True)
    if not o.no_shots:
        subprocess.run(["node", os.path.join(HERE, "shoot_draft.js"), shots, "--link=" + LINK], check=True)
    facts = json.load(open(os.path.join(shots, "facts.json"), encoding="utf-8"))
    off = ["%s: %s, the paper says %s" % (k, facts[k], v) for k, v in SAID.items() if facts[k] != v]
    if off:
        raise SystemExit("The room's rules have changed, reword draft_commissioner.html first:\n  " + "\n  ".join(off))
    html = open(os.path.join(HERE, "draft_commissioner.html"), encoding="utf-8").read()
    for name in set(re.findall(r"\{\{img:(\w+)\}\}", html)):
        im = Image.open(os.path.join(shots, name + ".png")).convert("RGB")   # stops here if a picture is missing
        im.save(os.path.join(page, "img", name + ".jpg"), "JPEG", quality=86, optimize=True)
        html = html.replace("{{img:%s}}" % name, "img/%s.jpg" % name)
    fill = {"qr": open(os.path.join(shots, "qr.svg"), encoding="utf-8").read(), "link": LINK, "linktext": LINK.replace("https://", ""), "year": str(facts["year"]),
            "date": dt.datetime.now(ZoneInfo("America/New_York")).strftime("%B %-d, %Y")}
    for k, v in fill.items():
        html = html.replace("{{%s}}" % k, v)
    left = re.findall(r"\{\{.*?\}\}", html)
    if left:
        raise SystemExit("unfilled placeholders: %s" % left)
    if o.font:
        shutil.copy(o.font, os.path.join(page, "Inter-latin.woff2"))
    src = os.path.join(page, "draft.html")
    with open(src, "w", encoding="utf-8") as f:
        f.write(html)
    subprocess.run(["node", os.path.join(HERE, "pdf.js"), src, OUT], check=True)
    print("wrote", OUT, f"{os.path.getsize(OUT) / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
