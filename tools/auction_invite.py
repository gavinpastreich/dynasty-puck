#!/usr/bin/env python3
"""One email to everybody on the weekly email's list: when the auction opens, where, and that they choose in the room how they want to be told.

Started by a person only (.github/workflows/auction-invite.yml), and switched off in the settings until the commissioner turns it on
(config/league.json, alerts.auctionInvite). The list is the league's mailbox itself, read by tools/alerts_email.py: it is on nobody's machine, in
no file and in no log. It is a list of email addresses and nothing more: which team somebody runs in the auction, and how they are told
there, is what they choose in the room (tools/auction-server/alerts.js), so this only tells them where.
  python3 tools/auction_invite.py test   to the league's own mailbox, to read it first
  python3 tools/auction_invite.py list   to the list: once for each opening time, all of them hidden from each other (BCC)
"""
import imaplib
import os
import smtplib
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import alerts_email as AE  # noqa: E402

INVITE = AE.A.get("auctionInvite") or {}


def message(opens, link):
    return f"Dynasty Puck auction: it opens {opens}", f"""The free-agent auction opens {opens}.

The room: {link}

Before then:
- Sign in as your team. Your password comes from the commissioner.
- Press "Alerts" in the room and choose how you want to be told while it's closed: a notification on your phone or computer, or an email. Being on this list doesn't turn that on.
- Some of your contracts are up? Say under "Contract calls" whom you keep and whom you let go. It closes when the auction opens, or earlier if the commissioner set a time.
- After one player in particular? Press the bell beside his name. You hear when he's put up, when somebody outbids you on him, and when about an hour is left.

You get this because you signed up for the weekly Dynasty Puck email. To leave that list, reply with 'unsubscribe'.
"""


def main(to):
    if to not in ("test", "list"):
        sys.exit("auction invitation: say test (to the league's own mailbox) or list (to everybody on it)")
    if not AE.ADDR or not AE.PW:
        sys.exit("auction invitation: the address or the DP_EMAIL_APP_PASSWORD secret is missing")
    opens, link = str(INVITE.get("opens") or "").strip(), str(INVITE.get("link") or "").strip()
    if to == "test":
        subject, text = message(opens or "(no day in the settings yet)", link or "(no address in the settings yet)")
        subject, people = "[Test] " + subject, [AE.ADDR]
    else:
        if INVITE.get("on") is not True:
            sys.exit("auction invitation: switched off (alerts.auctionInvite.on in config/league.json); nothing sent")
        if not opens or not link.startswith("https://"):
            sys.exit("auction invitation: the settings need the day it opens and the room's https address; nothing sent")
        subject, text = message(opens, link)
        seen = AE.already_emailed(subject, 90)
        if seen is not False:
            sys.exit("auction invitation: this one already went out; nothing sent" if seen else "auction invitation: couldn't see whether it went out already; nothing sent")
        imap = imaplib.IMAP4_SSL("imap.gmail.com", timeout=60)
        imap.login(AE.ADDR, AE.PW)
        people = sorted(AE.read_list(imap, look=True)[0])
        imap.logout()
        if not people:
            print("auction invitation: nobody is on the list; nothing sent")
            return
    with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=60) as smtp:
        smtp.login(AE.ADDR, AE.PW)
        AE.send(smtp, people, subject, text, bcc=to == "list")
    print("auction invitation: a test went to the league's own mailbox" if to == "test" else f"auction invitation: sent to {len(people)}")


if __name__ == "__main__":
    try:
        main(sys.argv[1] if len(sys.argv) > 1 else "")
    except Exception as e:
        print("auction invitation failed:", AE.no_addresses(e), file=sys.stderr)
        sys.exit(1)
