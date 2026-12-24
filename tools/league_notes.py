"""What the commissioner writes for the managers in config/league.json: a notice on top of the site (`notice`) and the rule changes with
their dates (`ruleChanges`), read for tools/build_data.py. Nothing here can stop a build: what can't
be used is left out, what is too long is cut, and each time a note says so in words. The notes are in the build's output and on
Commissioner Checks (DP.meta.setNotes), so whoever made the slip hears of it. Shown by assets/js/league-notes.js.
Test: tools/test/check_newseason.js."""
import datetime as dt
import re
from zoneinfo import ZoneInfo

ET = ZoneInfo("America/New_York")
NOTICE_MAX, RULE_MAX = 200, 300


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


HOW = 'write it like "2027-06-15", or "2027-06-15T19:00" with an Eastern time'


def read(cfg, y0):
    """{notice, ruleChanges, setNotes}, each only when there is something in it. y0: the year the season starts in."""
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

    if notes:
        out["setNotes"] = notes
    return out
