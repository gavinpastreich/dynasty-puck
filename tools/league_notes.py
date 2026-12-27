"""What the commissioner writes for the managers in config/league.json: a notice on top of the site (`notice`), the rule changes with
their dates (`ruleChanges`) and the league's own dates (`dates`), read for tools/build_data.py. Nothing here can stop a build: what can't
be used is left out, what is too long is cut, and each time a note says so in words. The notes are in the build's output and on
Commissioner Checks (DP.meta.setNotes), so whoever made the slip hears of it. Shown by assets/js/league-notes.js; the dates also go
into the calendar feeds (write_calendars). Also whether a team's `badge` can be read. Tests: tools/test/check_gate.js, check_newseason.js.

Also the arrangement everybody's auction room opens in (`auctionLayout`, a code from "Build your room" -> DP.meta.auctionLayout).

  python3 tools/league_notes.py config/league.json                      what is read from it, as JSON
  python3 tools/league_notes.py --into data/league.js A.json B.json     puts the auction room's arrangement into data that is already
                                                                        built: A's, or B's where A has none (tools/assemble_site.sh)"""
import datetime as dt
import json
import os
import re
import sys
from urllib.parse import unquote_plus
from zoneinfo import ZoneInfo

ET = ZoneInfo("America/New_York")
NOTICE_MAX, NAME_MAX, NOTE_MAX, RULE_MAX, DATES_MAX = 200, 60, 200, 300, 40


def line(x):
    """Any text as one plain line: no line breaks or other control characters (they would end a line in a calendar file)."""
    return re.sub(r"\s+", " ", re.sub(r"[\x00-\x1f\x7f-\x9f\u2028\u2029\u200b-\u200f\u202a-\u202e\u2066-\u2069]", " ", x)).strip()


def cut(x, n):
    return x if len(x) <= n else (x[:n - 1].rsplit(" ", 1)[0] if " " in x[n // 2:n - 1] else x[:n - 1]).rstrip(" ,;:.") + "…"


def moment(x):
    """"2027-06-15" -> (that date, None); "2027-08-14T19:00" or "2027-08-14 19:00" -> (date, the moment, in Eastern time unless
    it carries its own offset). ValueError for anything else."""
    s = line(x) if isinstance(x, str) else ""
    m = re.fullmatch(r"(\d{4}-\d\d-\d\d)(?:[T ](\d\d:\d\d(?::\d\d)?)(Z|[+-]\d\d:\d\d)?)?", s)
    if not m:
        raise ValueError(s)
    if not m[2]:
        return dt.date.fromisoformat(m[1]), None
    t = dt.datetime.fromisoformat(m[1] + "T" + m[2] + (m[3] or "").replace("Z", "+00:00"))
    t = (t if t.tzinfo else t.replace(tzinfo=ET)).astimezone(ET)
    return t.date(), t


# a team's drawn badge (teams[].badge), as assets/js/badge.js writes and reads it: shape-pattern-color-color-letters, or a drawing's name at the
# end, or that and the letters. The words are that file's own (tools/test/check_badge.js compares them); the drawings also those of badge-art.js
SHAPES = ("square", "circle", "shield", "hexagon", "banner", "puck", "diamond", "crest", "sweater", "rink", "seal", "free")
PATTERNS = ("plain", "ring", "stripe", "chevron", "checks", "half", "sash", "quarters", "split", "rays", "hoops", "bars")
DRAWINGS = ("sticks", "mask", "skate", "star", "flame", "bolt", "crown", "anchor", "peaks", "wave", "bear", "wildcat", "bull", "paws", "clover", "swords")


def art():
    """{name: path} of the drawings in assets/js/badge-art.js, which most pages don't load."""
    try:
        t = open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "js", "badge-art.js"), encoding="utf-8").read()
        return {k: v[1] for k, v in json.loads(re.search(r"BADGE_ART = (\{.*?\});\n", t, re.S)[1]).items()}
    except (OSError, TypeError, ValueError):
        return {}


ART = art()


def badge(x):
    """The badge's code as it is written, or "" for anything else: that team keeps the square with its letters."""
    m = re.fullmatch(r"([a-z]+)-([a-z]+)-[0-9a-f]{6}-[0-9a-f]{6}-(?:[a-z0-9]{1,3}|([a-z]{4,10})(?:-[a-z0-9]{1,3})?)", x, re.I | re.A) if isinstance(x, str) else None
    return x if m and m[1].lower() in SHAPES and m[2].lower() in PATTERNS and (not m[3] or m[3].lower() in DRAWINGS or m[3].lower() in ART) else ""


def badge_of(x):
    """What data/league.js has of a team's badge: its code, and its drawing where that is one the pages don't have."""
    b = badge(x)
    return dict({"badge": b}, **({"art": ART[d]} if (d := (b.lower().split("-") + [""])[4]) in ART else {})) if b else {}


HOW = 'write it like "2027-06-15", or "2027-06-15T19:00" with an Eastern time'


def tree(s):
    """A layout's code (assets/js/pieces.js, P.code): "R" or "C" (side by side, under each other), how many parts, then each one's share in
    two digits and the part itself: another group, or a piece (its letter, its style, "w6" for six across). The pieces' letters;
    ValueError when it isn't one."""
    got = []

    def part(p, deep):
        if deep > 35 or p >= len(s):
            raise ValueError(p)
        if s[p] in "RC":
            n, p = int(s[p + 1:p + 2], 36), p + 2
            if n < 2:
                raise ValueError(p)
            for _ in range(n):
                if not re.match(r"[0-9]{2}", s[p:]):
                    raise ValueError(p)
                p = part(p + 2, deep + 1)
            return p
        m = re.match(r"([a-z_])[0-9](?:w[0-9a-z])?", s[p:])
        if not m or len(got) >= 35:
            raise ValueError(p)
        got.append(m[1])
        return p + m.end()

    if part(0, 0) != len(s):
        raise ValueError(s)
    return got


def room(x):
    """`auctionLayout`: the code itself (with the names of self-named pieces after a space, as the builder shows it), or a link with it, also
    in the middle of the text "Copy it all" gives. ({l: code, n: names}, None), or (None, what is wrong with it); (None, None) when empty."""
    if x is None or x == "":
        return None, None
    no = "so the auction room opens as the draft room. It wants the code under \"Build your room\", or the link \"Copy it all\" gives."
    if not isinstance(x, str):
        return None, f"`auctionLayout` isn't a text in quotes, {no}"
    s = re.sub(r"^[Cc]ode:? ", "", line(x))
    if not s:
        return None, None
    link = re.search(r"[?&]l=([^&\s#]*)", s)
    if link:
        name = re.search(r"[?&]n=([^&\s#]*)", s)
        code, names = unquote_plus(link[1]), line(unquote_plus(name[1])) if name else ""
    else:
        code, _, names = s.partition(" ")
    try:
        if not set(tree(code)) - {"_"}:
            return None, f"`auctionLayout` is a layout without a single piece in it, {no}"
    except ValueError:
        return None, f"`auctionLayout` holds no layout that can be read (\"{cut(code, 40)}\": is it all there?), {no}"
    return dict({"l": code}, **({"n": names} if names.strip("~ ") else {})), None


def into(data, cfgs):
    """Writes the arrangement of the first of cfgs that has one into a built data/league.js; without any it takes out what is there."""
    text = open(data, encoding="utf-8").read()
    m = re.search(r"^DP\.meta=(\{.*\});?$", text, re.M)
    if not m:
        raise SystemExit(f"{data}: no DP.meta in it")
    meta = json.loads(m[1])
    was = meta.pop("auctionLayout", None)
    got = next((r for r in (room(c.get("auctionLayout"))[0] for c in cfgs) if r), None)
    if got:
        meta["auctionLayout"] = got
    if got != was:
        with open(data, "w", encoding="utf-8") as f:
            f.write(text[:m.start(1)] + json.dumps(meta, ensure_ascii=False, separators=(",", ":")) + text[m.end(1):])
    return got


def read(cfg, y0):
    """{notice, ruleChanges, dates, auctionLayout, setNotes}, each only when there is something in it. y0: the year the season starts in."""
    out, notes = {}, []
    say = notes.append

    def said(x, what):
        """A text field: the text, or None with a note when it is something else."""
        if x is None or isinstance(x, str):
            return line(x or "")
        say(f'{what} isn\'t a text in quotes, so it is left out.')
        return None

    # ---- the notice
    n = cfg.get("notice")
    if n is not None and not isinstance(n, dict):
        say('`notice` isn\'t written as {"text": "...", "until": "..."}, so no notice is shown.')
    elif n:
        text = said(n.get("text"), "The notice's `text`")
        if text:
            try:
                day, at = moment(n.get("until"))
            except ValueError:
                say(f"The notice isn't shown: `until` has to be the last day it stands there ({HOW}).")
            else:
                if len(text) > NOTICE_MAX:
                    say(f"The notice has {len(text)} characters; {NOTICE_MAX} fit, so its end is cut off.")
                # a day counts to its end in Eastern time
                end = at or dt.datetime.combine(day + dt.timedelta(days=1), dt.time(), ET)
                out["notice"] = {"text": cut(text, NOTICE_MAX), "until": end.isoformat()}
                link = said(n.get("link"), "The notice's `link`")
                site = (cfg.get("alerts") or {}).get("siteUrl") or ""
                if link and site and link.startswith(site + "#/"):
                    link = link[len(site):]   # one of the site's own pages, copied with its whole address
                if link:
                    if re.fullmatch(r"(#/|https://)[^\s\"'<>\\]+", link) and len(link) <= 300:
                        out["notice"]["link"] = link
                    else:
                        say('The notice is shown without its link: it has to start with "https://", or with "#/" for a page of the site.')

    def rows(key, form):
        v = cfg.get(key)
        if v is None:
            return []
        if not isinstance(v, list):
            say(f"`{key}` isn't a list ([ ... ]), so nothing of it is shown.")
            return []
        for i, x in enumerate(v):
            if not isinstance(x, dict):
                say(f"`{key}`, entry {i + 1} isn't written as {form}, so it is left out.")
        return [(i + 1, x) for i, x in enumerate(v) if isinstance(x, dict)]

    # ---- rule changes, newest first
    got = []
    for i, x in rows("ruleChanges", '{"date": "...", "text": "..."}'):
        text = said(x.get("text"), f"`ruleChanges`, entry {i}: `text`")
        if not text:
            if text == "":
                say(f"`ruleChanges`, entry {i} has no `text`, so it is left out.")
            continue
        try:
            day, _ = moment(x.get("date"))
        except ValueError:
            say(f"`ruleChanges`, \"{cut(text, 40)}\" is left out: its date can't be read ({HOW.split(',')[0]}).")
            continue
        if len(text) > RULE_MAX:
            say(f"`ruleChanges`, \"{cut(text, 40)}\" has {len(text)} characters; {RULE_MAX} fit, so its end is cut off.")
        got.append({"date": day.isoformat(), "text": cut(text, RULE_MAX)})
    if got:
        out["ruleChanges"] = sorted(got, key=lambda x: x["date"], reverse=True)

    # ---- the league's dates, in their order
    got = []
    for i, x in rows("dates", '{"date": "...", "name": "..."}'):
        name = said(x.get("name"), f"`dates`, entry {i}: `name`")
        if not name:
            if name == "":
                say(f"`dates`, entry {i} has no `name`, so it is left out.")
            continue
        who = f"`dates`, \"{cut(name, 40)}\""
        try:
            day, at = moment(x.get("date"))
        except ValueError:
            say(f"{who} is left out: its date can't be read ({HOW}).")
            continue
        if not y0 - 1 <= day.year <= y0 + 3:
            say(f"{who} is left out: {day.isoformat()} is years away from this season. Check the year.")
            continue
        if len(name) > NAME_MAX:
            say(f"{who} has a name of {len(name)} characters; {NAME_MAX} fit, so its end is cut off (`note` has room for more).")
        d = {"date": day.isoformat(), "name": cut(name, NAME_MAX)}
        if at:
            d["at"] = at.isoformat()
        note = said(x.get("note"), f"{who}: `note`")
        if note:
            if len(note) > NOTE_MAX:
                say(f"{who} has a note of {len(note)} characters; {NOTE_MAX} fit, so its end is cut off.")
            d["note"] = cut(note, NOTE_MAX)
        if d not in got:
            got.append(d)
    if len(got) > DATES_MAX:
        say(f"`dates` has {len(got)} entries; the {DATES_MAX} latest are used. Take out the old ones.")
    if got:
        out["dates"] = sorted(got, key=lambda d: (d["date"], d.get("at") or ""))[-DATES_MAX:]
    # ---- the arrangement of everybody's auction room
    lay, wrong = room(cfg.get("auctionLayout"))
    if lay:
        out["auctionLayout"] = lay
    if wrong:
        say(wrong)
    # ---- the teams' badges
    for t in cfg.get("teams") or []:
        if t.get("badge") and not badge(t["badge"]):
            say(f"`teams`, {t.get('name')}: this `badge` can't be read, so the team keeps the square with its letters: \"{cut(line(str(t['badge'])), 60)}\". "
                "Copy the code once more from the page Team colors.")
    if notes:
        out["setNotes"] = notes
    return out


def events(dates, uid, stamp, site, esc):
    """The dates as lines of a calendar file. A date without a time is an all-day event, reminded of at 6 PM the evening before; one
    with a time a day before. uid: what makes this feed's events its own. The name makes the event, not its place in the list: a
    date that moves takes the event in the manager's calendar along."""
    out, seen = [], {}
    for d in dates:
        k = re.sub(r"[^a-z0-9]+", "-", d["name"].lower()).strip("-") or "date"
        seen[k] = seen.get(k, 0) + 1
        k += f"-{seen[k]}" if seen[k] > 1 else ""
        if d.get("at"):
            t = dt.datetime.fromisoformat(d["at"]).astimezone(dt.timezone.utc)
            when = [f"DTSTART:{t:%Y%m%dT%H%M%SZ}", f"DTEND:{t + dt.timedelta(hours=1):%Y%m%dT%H%M%SZ}"]
        else:
            t = dt.date.fromisoformat(d["date"])
            when = [f"DTSTART;VALUE=DATE:{t:%Y%m%d}", f"DTEND;VALUE=DATE:{t + dt.timedelta(days=1):%Y%m%d}", "TRANSP:TRANSPARENT"]
        name, link = esc("Dynasty Puck: " + d["name"]), f"{site}#/calendar"
        out += ["BEGIN:VEVENT", f"UID:{uid}-d-{k}@dynastypuck", f"DTSTAMP:{stamp}", *when, f"SUMMARY:{name}",
                f"DESCRIPTION:{esc((d['note'] + ' ' if d.get('note') else '') + 'All the dates: ' + link)}", f"URL:{link}",
                "BEGIN:VALARM", "ACTION:DISPLAY", f"DESCRIPTION:{name}", f"TRIGGER:{'-P1D' if d.get('at') else '-PT6H'}", "END:VALARM", "END:VEVENT"]
    return out


if __name__ == "__main__":
    args = sys.argv[1:]
    data = args[1] if args[:1] == ["--into"] else None
    cfgs = [json.load(open(f, encoding="utf-8")) for f in args[2 if data else 0:]]
    if not cfgs:
        raise SystemExit(__doc__)
    if data:
        lay = into(data, cfgs)
        print("Auction room: " + (lay["l"] if lay else "the draft room for everybody"))
    else:
        print(json.dumps(read(cfgs[0], int(str(cfgs[0].get("season", "2026"))[:4])), ensure_ascii=False))
