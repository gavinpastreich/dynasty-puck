#!/usr/bin/env python3
"""Pictures for the group chat, four screens and a line each: the new version of the site, and the auction's test night.

    python3 tools/guide/build_news_card.py site [out.png]        docs/NEW_SITE_FOR_THE_CHAT.png
    python3 tools/guide/build_news_card.py auction [out.png]     docs/TEST_NIGHT_FOR_THE_CHAT.png

Each takes its screens from this checkout with shoot.js or shoot_auction.js (needs Playwright: PW_PATH to point at it; about
half a minute) and lays them out at 1080 x 1350, the size a phone's chat shows without cutting. The words are in CARDS below.
"""
import html, os, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CARDS = {
    "site": {
        "out": "NEW_SITE_FOR_THE_CHAT.png", "shoot": "shoot.js",
        "top": ("The league site has a new look", "Your team, favorites and old links are still there. 90 color schemes, too."),
        "screens": [
            ("today", "What needs you today", "Lineup, injuries and deadlines, first on the Dashboard"),
            ("live", "Your week, live", "Every category, and your chance to win"),
            ("short", "A trade in short", "Who it helps, and why, before all the detail"),
            ("juniors", "World Juniors", "Your prospects there: when they play, and how they do"),
        ],
        "foot": "gavinpastreich.github.io/dynasty-puck"},
    "auction": {
        "out": "TEST_NIGHT_FOR_THE_CHAT.png", "shoot": "shoot_auction.js",
        "top": ("Try our own auction room", "A test night. Nothing counts, so bid like it\u2019s not your money."),
        "screens": [
            ("signin", "Easy to get in", "Pick your team, type your password. Your phone remembers it"),
            ("nominate", "Put a player up", "Find him, open the bidding, and set your most if you like"),
            ("lotbid", "Bid from the couch", "Type your most and it bids for you, or go up a step at a time"),
            ("refused", "Can\u2019t overbid by accident", "It knows your cap space and your open spots"),
        ],
        "foot": "The link and your password come in the next message"},
}

def main():
    if len(sys.argv) < 2 or sys.argv[1] not in CARDS:
        sys.exit(__doc__)
    C = CARDS[sys.argv[1]]
    out = os.path.abspath(sys.argv[2]) if len(sys.argv) > 2 else os.path.join(ROOT, "docs", C["out"])
    with tempfile.TemporaryDirectory() as work:
        subprocess.run(["node", os.path.join(HERE, C["shoot"]), work] + ([s[0] for s in C["screens"]] if C["shoot"] == "shoot.js" else []), check=True)
        cards = "".join('<figure><div class="shot"><img src="%s.png" alt=""></div><figcaption><b>%s</b>%s</figcaption></figure>' % (n, html.escape(t), html.escape(d)) for n, t, d in C["screens"])
        page = os.path.join(work, "card.html")
        with open(page, "w", encoding="utf-8") as f:
            f.write("""<!doctype html><meta charset="utf-8"><style>
* { box-sizing: border-box; margin: 0; }
body { width: 1080px; height: 1350px; padding: 44px 48px 0; background: radial-gradient(1200px 700px at 85%% -10%%, #3a2314, #0d1117 60%%); color: #e6edf3; font: 26px/1.3 Inter, "Segoe UI", Roboto, system-ui, sans-serif; }
header { display: flex; gap: 22px; align-items: center; margin-bottom: 30px; }
header img { width: 92px; height: 92px; border-radius: 22px; }
h1 { font-size: 50px; line-height: 1.1; letter-spacing: -.02em; }
header p { color: #9da7b3; font-size: 24px; margin-top: 6px; }
main { display: grid; grid-template-columns: 1fr 1fr; gap: 26px; }
figure { background: #161b22; border: 1px solid #30363d; border-radius: 24px; overflow: hidden; height: 516px; display: flex; flex-direction: column; }
.shot { flex: 1; overflow: hidden; position: relative; padding-top: 10px; display: grid; align-content: safe center; }
.shot img { width: 100%%; display: block; }
.shot::after { content: ""; position: absolute; inset: auto 0 0; height: 60px; background: linear-gradient(transparent, #161b22); }
figcaption { padding: 12px 22px 18px; font-size: 22px; color: #9da7b3; }
figcaption b { display: block; color: #f0883e; font-size: 29px; line-height: 1.25; }
footer { text-align: center; font-size: 28px; font-weight: 650; margin-top: 26px; }
</style><header><img src="file://%s/assets/icon-192.png" alt=""><div><h1>%s</h1><p>%s</p></div></header><main>%s</main><footer>%s</footer>""" % (ROOT, html.escape(C["top"][0]), html.escape(C["top"][1]), cards, html.escape(C["foot"])))
        subprocess.run(["node", "-e", """
const { chromium } = require(process.env.PW_PATH || 'playwright');
(async () => { const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1080, height: 1350 } });
  await p.goto('file://' + process.argv[1]); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
  await p.screenshot({ path: process.argv[2] }); await b.close(); })();
""", page, out], check=True)
    print("%s (%d KB)" % (os.path.relpath(out, ROOT), os.path.getsize(out) // 1024))

if __name__ == "__main__":
    main()
