"""Checks for the Daily Faceoff readers: injury text and expected-return labels (tools/research/scrape_dfo.py) and
which player a DFO name stands for (dfo_matcher() / attach_depth() in tools/build_data.py), including two players
with one name on one club (Vancouver's Elias Petterssons, F and D) and names the NHL, DFO and Fantrax spell
differently. Fifth data audit, 2026-12-18.

    python tools/test/check_dfo.py
"""
import datetime as dt
import json
import os
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools"))
sys.path.insert(0, os.path.join(ROOT, "tools", "research"))
import build_data as B  # noqa: E402
import scrape_dfo as D  # noqa: E402

n = fails = 0


def ok(cond, msg):
    global n, fails
    n += 1
    if not cond:
        fails += 1
        print("FAIL", msg)


# ---------------------------------------------------------------- injury text
for details, name, want in [
    ("Pettersson (upper-body) left Wednesday's game.", "Elias Pettersson", "upper-body"),
    ("Pettersson (F) left Wednesday's game and did not return.", "Elias Pettersson", ""),
    ("Šmits (upper-body) won't play Saturday.", "Alberts Smits", "upper-body"),
    ("Mølgaard (lower-body) is day-to-day.", "Oscar Fisker Molgaard", "lower-body"),
    ("Hughes (LW) is out.", "Jack Hughes", ""),
    ("Hughes (knee) is out.", "Jack Hughes", "knee"),
    ("No parentheses here.", "Jack Hughes", ""),
]:
    got = D.injury_text(details, name)
    ok(got == want, f"injury_text({details!r}, {name!r}) = {got!r}, want {want!r}")

# ---------------------------------------------------------------- expected return
for details, want in [
    ("Shesterkin underwent surgery and will miss the remainder of the 2026-27 season.", "Season"),
    ("Palmieri suffered a season-ending knee injury.", "Season"),
    ("Placed on Season Ending Injury Reserve.", "Season"),
    ("He is out for the season.", "Season"),
    ("Catton will be sidelined for the rest of the season.", "Season"),
    ("He avoided a season-ending injury and is day-to-day.", "Day-to-day"),
    ("Luckily it is not season-ending.", ""),
    ("MacKinnon is expected back before the end of the month.", ""),
    ("Out for a month at most, back in two weeks.", ""),
    ("Bichsel will be re-evaluated next month.", ""),
    ("Samuelsson will be out at least a month.", "Months"),
    ("Expected to miss 6-8 months after surgery.", "Months"),
    ("He'll miss two to three months.", "Months"),
    ("Out several months.", "Months"),
    ("He is month-to-month.", "Months"),
    ("He is week-to-week with a lower-body injury.", "Week-to-week"),
    ("Listed as day-to-day.", "Day-to-day"),
]:
    got = D.expected_return(details)
    ok(got == want, f"expected_return({details!r}) = {got!r}, want {want!r}")

# ---------------------------------------------------------------- names
for a, b in [("Bo Groulx", "Benoit-Olivier Groulx"), ("Jack St. Ivany", "John St. Ivany"), ("Atley Calvert", "Atlee Calvert"),
             ("Bokondji Imama", "Boko Imama"), ("Oscar Fisker Mølgaard", "Oscar Fisker Molgaard"), ("Nico Daws", "Nicolas Daws"),
             ("Elias Nils Pettersson", "Elias Pettersson"), ("Æsir Ødegård", "Aesir Odegard")]:
    ok(B.norm_name(a) == B.norm_name(b), f"norm_name({a!r}) = {B.norm_name(a)!r} vs {B.norm_name(b)!r}")
ok(B.norm_name("Jack Hughes") != B.norm_name("John Hughes"), "the St. Ivany alias is for his full name only")


def pl(pid, name, team, pos, kind="S", nt=None):
    return {"id": pid, "n": name, "t": team, "nt": nt or team, "pos": pos, "kind": kind}


players = {p["id"]: p for p in [
    pl("*F*", "Elias Pettersson", "VAN", "C"),
    pl("*D*", "Elias Pettersson", "VAN", "D"),
    pl("*IM*", "Boko Imama", "FLA", "LW"),
    pl("*OM*", "Oscar Fisker Molgaard", "SEA", "C"),
    pl("*ND*", "Nicolas Daws", "WPG", "G", kind="G"),
    pl("*TR*", "Some Traded", "BOS", "RW", nt="NYR"),
    pl("*S1*", "Same Name", "CHI", "C"),
    pl("*S2*", "Same Name", "DAL", "C"),
]}
depth = {"teams": {"VAN": {"pos": {"Elias Pettersson": "F", "Elias Nils Pettersson": "D"}}}}
find = B.dfo_matcher(players, depth)
ok((find("VAN", "Elias Pettersson") or {}).get("id") == "*F*", "VAN Elias Pettersson -> the forward (depth pos map)")
ok((find("VAN", "Elias Nils Pettersson") or {}).get("id") == "*D*", "VAN Elias Nils Pettersson -> the defenseman")
ok((find("VAN", "Elias Pettersson", "D") or {}).get("id") == "*D*", "an explicit D wins over the map")
ok(B.dfo_matcher(players)("VAN", "Elias Pettersson") is None, "two with one name and no position: no guess")
ok((find("FLA", "Bokondji Imama") or {}).get("id") == "*IM*", "Bokondji -> Boko Imama")
ok((find("SEA", "Oscar Fisker Mølgaard") or {}).get("id") == "*OM*", "Mølgaard -> Molgaard")
ok((find("WPG", "Nico Daws", "G") or {}).get("id") == "*ND*", "Nico -> Nicolas Daws")
ok((find("NYR", "Some Traded") or {}).get("id") == "*TR*", "his NHL team now")
ok((find("BOS", "Some Traded") or {}).get("id") == "*TR*", "his preseason team")
ok((find("TOR", "Some Traded") or {}).get("id") == "*TR*", "only one with the name: matched on name")
ok((find("CHI", "Same Name") or {}).get("id") == "*S1*", "same name, the club decides")
ok(find("TOR", "Same Name") is None, "same name, neither club: no guess")

# ---------------------------------------------------------------- attach_depth end to end
tmp = tempfile.mkdtemp()
B.RESEARCH, B.AV_DIR, B.GL_DIR = tmp, os.path.join(tmp, "avail"), os.path.join(tmp, "gamelog")   # no lists or logs yet
B._TODAY[:] = [dt.date(2026, 12, 18)]
json.dump({"updated": "2026-12-18", "teams": {"VAN": {
    "f1": ["Elias Pettersson", "Brock Boeser"], "d1": ["Elias Nils Pettersson"], "pp1": ["Elias Pettersson"],
    "pk1": ["Elias Nils Pettersson"], "pos": {"Elias Pettersson": "F", "Elias Nils Pettersson": "D", "Brock Boeser": "F"}}}},
    open(os.path.join(tmp, "depth.json"), "w"))
json.dump({"items": [{"name": "Elias Pettersson", "team": "VAN", "status": "DTD", "injury": "upper-body", "ret": "Day-to-day",
                      "date": "2026-12-17", "pos": "F"}]}, open(os.path.join(tmp, "injuries.json"), "w"))
B.attach_depth(players)
F, Dd = players["*F*"], players["*D*"]
ok(F.get("dep", {}).get("ln") == "F1" and F["dep"].get("pp") == 1, f"forward gets F1 / PP1: {F.get('dep')}")
ok(Dd.get("dep", {}).get("ln") == "D1" and Dd["dep"].get("pk") == 1 and "pp" not in Dd["dep"], f"defenseman gets D1 / PK1 only: {Dd.get('dep')}")
ok(F.get("inj", [None])[0] == "DTD", "the forward's injury goes to the forward")
ok("inj" not in Dd, "the defenseman isn't listed as hurt")

# ---------------------------------------------------------------- old news, and since when a player is listed
os.makedirs(B.AV_DIR)
os.makedirs(B.GL_DIR)
row = lambda nm, st="DTD", ps="F": [nm, "WPG", st, ps]
json.dump({"2026-11-21": [row("Back Then"), row("Still Hurt")], "2026-12-15": [row("Still Hurt")],
           "2026-12-16": [row("Still Hurt"), ["No News", "WPG", "IR"]], "2026-12-17": [row("Still Hurt"), ["No News", "WPG", "IR"], row("Back Then")],
           "2026-12-18": [row("New Tonight")]}, open(os.path.join(B.AV_DIR, "injury_days.json"), "w"))
for d, ids in {"2026-11-21": "13", "2026-11-23": "13", "2026-11-25": "1", "2026-12-14": "3", "2026-12-17": "13"}.items():
    json.dump({"s": {i: ["WPG", "TOR"] for i in ids}, "g": {}}, open(os.path.join(B.GL_DIR, d + ".json"), "w"))
people = {p["id"]: dict(p, nhl=i) for i, p in enumerate([pl("*1*", "Back Then", "WPG", "C"), pl("*2*", "Still Hurt", "WPG", "C"), pl(
    "*3*", "One Game", "WPG", "C"), pl("*4*", "No News", "WPG", "C"), pl("*5*", "New Tonight", "WPG", "C")], 1)}


def listed(nm, date, injury="personal", ret="", detail="His news."):
    it = {"name": nm, "team": "WPG", "pos": "F", "status": "DTD", "injury": injury, "ret": ret, "date": date, "detail": detail}
    k = B.date_injuries([it], B.dfo_matcher(people), "2026-12-18")
    return k, it["injury"], it["ret"], it["date"], it["detail"] == B.NO_INJ_NEWS


ok(listed("Back Then", "2026-11-21") == (1, "", "", "2026-12-17", True), "two games between the news and the list: the reason goes, listed since December 17")
ok(listed("Back Then", "2026-12-17") == (0, "personal", "", "2026-12-17", False), "news from the night he was listed stays")
ok(listed("Still Hurt", "2026-11-21", ret="Weeks") == (0, "personal", "Weeks", "2026-11-21", False), "no games since the news: it stays")
ok(listed("One Game", "2026-12-14") == (0, "personal", "", "2026-12-14", False), "one game since the news: it stays")
ok(listed("No News", "2026-12-18", "", "", B.NO_INJ_NEWS) == (0, "", "", "2026-12-16", True), "no news of his own: the first night on the list, not the page's last update")
ok(listed("New Tonight", "2026-12-17", "", "", B.NO_INJ_NEWS)[3] == "2026-12-18", "first listed tonight, whether or not tonight is stored already")
src = open(os.path.join(ROOT, "tools", "research", "scrape_dfo.py"), encoding="utf-8").read()
ok(B.NO_INJ_NEWS in src, "the reader still writes the words date_injuries() looks for")

# ---------------------------------------------------------------- one team's page doesn't come: that team stays as last read
_page, _here = D.page, D.HERE
with tempfile.TemporaryDirectory() as tmp:
    clubs = [{"slug": "edmonton-oilers", "name": "E", "ab": "EDM"}] + [{"slug": f"club-{i}", "name": f"C{i}", "ab": f"C{i:02d}"} for i in range(31)]

    def fake(slug, down=(), healed=()):
        if slug in down:
            raise TimeoutError("timed out")
        ab = next(c["ab"] for c in clubs if c["slug"] == slug)
        men = [{"name": f"{ab} One", "groupIdentifier": "f1"}, {"name": f"{ab} Hurt", "groupIdentifier": "ir", "injuryStatus": None if slug in healed else "ir"}]
        if slug in healed:
            men[1]["groupIdentifier"] = "f2"
        return {"nhlTeams": clubs, "combinations": {"teamAbbreviation": ab, "teamName": ab, "updatedAt": "2026-12-20", "players": [] if slug == "club-9" and down else men}}
    D.HERE = tmp
    try:
        import contextlib
        import io
        read = lambda f: json.load(open(os.path.join(tmp, f), encoding="utf-8"))   # noqa: E731
        with contextlib.redirect_stdout(io.StringIO()):
            D.page = fake
            D.main()
            a = read("depth.json")["teams"], read("injuries.json")["items"]
            D.page = lambda slug: fake(slug, ("club-3",), ("club-5",))
            D.main()
            b = read("depth.json")["teams"], read("injuries.json")["items"]
        ok(len(a[0]) == 32 and len(a[1]) == 32, f"every page read: 32 teams, one injury each ({len(a[0])}, {len(a[1])})")
        ok(b[0].get("C03") == a[0]["C03"] and b[0].get("C09") == a[0]["C09"], "a page that timed out, one with nobody on it: those teams' lines stay as last read")
        got = {x["team"] for x in b[1]}
        ok({"C03", "C09"} <= got and "C05" not in got and len(got) == 31, f"... and so do their injured players; a player who is back is back ({sorted(set(x['team'] for x in a[1]) - got)} gone)")
    finally:
        D.page, D.HERE = _page, _here

print(f"check_dfo: {n - fails}/{n} passed")
sys.exit(1 if fails else 0)
