#!/usr/bin/env python3
"""The auction's invitation to the weekly email's list (tools/auction_invite.py), against a mailbox and a mail server that are only pretended:
off in the settings and started by a person only; a test goes to the league's own mailbox alone; to the list once, everybody hidden from
everybody, new sign-ups left new for the run that welcomes them; no address in what it prints, an error included. No network.
Usage: python tools/test/check_auction_invite.py"""
import contextlib
import io
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import auction_invite as I  # noqa: E402

AE = I.AE
n = fails = 0


def ok(c, m):
    global n, fails
    n += 1
    if not c:
        fails += 1
        print("  FAIL", m)


BOX = "league@example.test"
A, B, C = "one@example.test", "two@example.test", "three@example.test"
inbox = [(A, "Dynasty Puck HQ: subscribe ROO"), (B, "subscribe"), (C, "Subscribe please"), (B, "Unsubscribe"), (BOX, "subscribe")]
sent, stored, state = [], [], {"imap": True, "refuse": False}


class Imap:
    def __init__(self, *a, **k):
        if not state["imap"]:
            raise OSError("no answer for " + BOX)

    def login(self, *a):
        pass

    def logout(self):
        pass

    def select(self, box, readonly=False):
        self.box, self.ro = box, readonly
        return "OK", [b"1"]

    def search(self, charset, *q):
        if self.box == "INBOX":
            return "OK", [b" ".join(str(i).encode() for i in range(len(inbox)))]
        key = q[-1].strip('"').lower()   # (Gmail finds the words anywhere in the subject)
        return "OK", [b" ".join(str(i).encode() for i, m in enumerate(sent) if key in m[1]["Subject"].lower())]

    def fetch(self, i, what):
        who, subj = inbox[int(i)] if self.box == "INBOX" else (BOX, sent[int(i)][1]["Subject"])
        return "OK", [(b"1 (FLAGS () BODY[HEADER] {1}", f"From: {who}\r\nSubject: {subj}\r\n\r\n".encode())]

    def store(self, *a):
        assert not self.ro
        stored.append(a)


class Smtp:
    def __init__(self, *a, **k):
        pass

    def __enter__(self):
        return self

    def __exit__(self, *a):
        pass

    def login(self, *a):
        pass

    def send_message(self, msg, from_addr=None, to_addrs=None):
        if state["refuse"]:
            raise RuntimeError(f"550 <{A}>: no such user")
        sent.append((to_addrs or [msg["To"]], msg))


AE.ADDR, AE.PW = BOX, "not a password"
AE.imaplib.IMAP4_SSL, AE.smtplib.SMTP_SSL = Imap, Smtp


def run(to, **invite):
    I.INVITE = invite
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        try:
            I.main(to)
        except SystemExit as e:
            print(e)
    said = out.getvalue()
    ok("@" not in said, f"no address in what it prints: {said}")
    return said


SET = {"on": True, "opens": "Monday, July 6, 7 PM ET", "link": "https://auction.example.test/"}
cfg = json.load(open(os.path.join(ROOT, "config", "league.json"), encoding="utf-8"))["alerts"]["auctionInvite"]
ok(cfg["on"] is False, "it ships switched off")
flow = open(os.path.join(ROOT, ".github", "workflows", "auction-invite.yml"), encoding="utf-8").read()
ok(re.findall(r"^  (\w+):$", flow[flow.index("\non:"):flow.index("\npermissions")], re.M) == ["workflow_dispatch"], "only a person can start it")
ok("auction_invite" not in "".join(open(os.path.join(ROOT, ".github", "workflows", f), encoding="utf-8").read() for f in os.listdir(os.path.join(ROOT, ".github", "workflows")) if f != "auction-invite.yml"), "no other job does")

for bad in ({}, dict(SET, on=False), dict(SET, on="true"), dict(SET, opens=""), dict(SET, link=""), dict(SET, link="http://x.example")):
    said = run("list", **bad)
    ok(not sent and "nothing sent" in said, f"to the list with {bad}: {said}")
ok(not sent and "say test" in run(""), "without saying to whom: nothing")
run("test")
ok(len(sent) == 1 and sent[0][0] == [BOX] and sent[0][1]["Subject"].startswith("[Test] "), "a test, before anything is set: to the league's own mailbox alone")
run("test", **SET)
ok(len(sent) == 2 and sent[1][0] == [BOX] and SET["link"] in sent[1][1].get_content(), "a test of the finished message too")
sent_before = len(sent)
state["imap"] = False
ok("nothing sent" in run("list", **SET) and len(sent) == sent_before, "the Sent folder can't be read: nothing")
state["imap"] = True
said = run("list", **SET)
ok(len(sent) == 3 and sent[2][0] == sorted([A, C]) and "sent to 2" in said, f"to the list: who signed up and didn't leave, a test before it doesn't stand in the way: {said}")
m = sent[2][1]
ok(m["To"] == BOX and A not in m.as_string() and C not in m.as_string() and SET["opens"] in m["Subject"] and SET["opens"] in m.get_content() and "unsubscribe" in m.get_content(), "nobody sees anybody else's address; the day, and how to leave the list, are in it")
ok(not stored, "a new sign-up stays unread for the run that welcomes it")
ok("already" in run("list", **SET) and len(sent) == 3, "a second time: nothing")
run("list", **dict(SET, opens="Tuesday, July 7, 7 PM ET"))
ok(len(sent) == 4, "another opening day is another message")
inbox.clear()
ok("nobody" in run("list", **dict(SET, opens="Friday")) and len(sent) == 4, "an empty list")
inbox.append((A, "subscribe"))
state["refuse"] = True
try:
    I.INVITE = dict(SET, opens="Saturday")
    I.main("list")
    ok(False, "a refused address is an error")
except RuntimeError as e:
    ok("@" not in AE.no_addresses(e), "... whose text goes to the log without it")
src = open(os.path.join(ROOT, "tools", "auction_invite.py"), encoding="utf-8").read()
ok(not re.search(r"print\([^\n]*[ ,(]e[,)]", src.replace("no_addresses(e)", "")), "it prints no error with the addresses in it")

print(f"{'✅' if not fails else '❌'} auction invitation: {n - fails}/{n} ok")
sys.exit(1 if fails else 0)
