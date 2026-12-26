#!/usr/bin/env python3
"""A second opinion on an auction: the league's auction rules once more, in Python, written from the words for people only
(docs/AUCTION_ROOM.md, docs/AUCTION_DECISIONS.md, the Rules pages, config/league.json), never from the room's own code. It takes
the start of an auction and every move sent to it, works out by itself what should have happened (the price, who leads, when each
clock ends, who won, years and pay, every team's money, spots and highest bid, whose turn it is, what an undo or a correction
changes) and compares that with what our room said.

    python3 tools/test/auction_referee.py <the server's data folder>      after the real auction (base.json, records.jsonl, state.json)
    python3 tools/test/auction_referee.py <backup or download .json>      with one file only (raw/auctions/ has such a one): what its history can prove
    python3 tools/test/auction_referee.py <trace.jsonl> [...]             auctions written down by tools/test/auction_trace.js
        -v  every difference, not only the first of each auction

Money is in hundredths of $1M, as the room's files have it. "OPEN" in a comment: the documents don't say, and the referee does what
the room does (the list is in docs/AUCTION_ROOM.md, "The fine print")."""
import copy
import csv
import datetime as dt
import io
import json
import os
import sys
from zoneinfo import ZoneInfo

MIN_MS = 60000


# ---------------------------------------------------------------------------------------------------------------- the clocks
class Nights:
    """The hours when the clocks stand still: every night from `from` to `to`, in the league's own time zone."""

    def __init__(self, sleep):
        self.on = bool(sleep and sleep.get('on')) and sleep['from'] != sleep['to']
        if self.on:
            self.a, self.b, self.tz = sleep['from'], sleep['to'], ZoneInfo(sleep['tz'])
            self.memo = {}

    def _local(self, day, minutes):
        return int(dt.datetime(day.year, day.month, day.day, minutes // 60, minutes % 60, tzinfo=self.tz).timestamp()) * 1000

    def _from(self, t):
        """the nights that end after t, in order"""
        day = dt.datetime.fromtimestamp(t / 1000, self.tz).date() - dt.timedelta(days=1)
        while True:
            if day not in self.memo:
                self.memo[day] = (self._local(day, self.a), self._local(day if self.b > self.a else day + dt.timedelta(days=1), self.b))
            s, e = self.memo[day]
            if e > t:
                yield s, e
            day += dt.timedelta(days=1)

    def asleep(self, t):
        if not self.on:
            return False
        s, e = next(self._from(t))
        return s <= t < e

    def add(self, t, ms):
        """t plus ms of time the clocks run"""
        if not self.on or ms <= 0:
            return t + ms
        for s, e in self._from(t):
            if t < s:
                if ms <= s - t:
                    return t + ms
                ms -= s - t
            t = e

    def between(self, a, b):
        """how long the clocks run from a to b"""
        if not self.on or b <= a:
            return b - a
        left, t = 0, a
        for s, e in self._from(a):
            if t < s:
                left += min(s, b) - t
            t = e
            if b <= e:
                return left


# ---------------------------------------------------------------------------------------------------------------- the auction
class Lot:
    def __init__(self, id, pid, nom, by, bid, ends):
        self.id, self.pid, self.nom, self.by, self.bid, self.ends = id, pid, nom, by, bid, ends
        self.back = []          # what to go back to when a bid is undone
        self.since = 0          # when the leader's bid was made (by his max: when he set that)
        self.tok = nom          # whose nomination it took (None: nobody's)
        self.spent = False      # nobody's, and none to take back if his sale is reopened


class No(Exception):
    """the rules refuse this move"""


class Referee:
    def __init__(self, base):
        b = json.loads(json.dumps(base))
        self.set, self.status, self.order = b['settings'], b['status'], b['order']
        self.nights = Nights(self.set['sleep'])
        self.teams = {t['t']: t for t in b['teams']}
        self.pool, self.calls = b['pool'], {c['id']: c for c in b.get('calls') or []}
        self.lots, self.sales, self.n = [], [], b.get('nl', 0)
        self.maxes = {}         # (team, player) -> [amount, when it was set]
        self.tok, self.owe = dict(b['tok']), dict(b.get('owe') or {})
        self.queues, self.turn, self.quiet, self.empty, self.last = {}, None, 0, 0, None
        self.paused, self.wait = None, False
        self.closing = None     # "Last players": {'end': does the auction end with the last one sold, 'on': the team that was on the clock}
        self.closes = None      # "Last players" at a time set before: {'at': when, 'end': as above}
        self.trades = []        # between two teams, while the auction is on
        self.g = 0              # counts the moves: an undo takes back one move on a player, with every bid it set off there
        self.set_in = {}        # (team, player) -> the max it replaced, in this move
        self.way = {}           # player up -> the bids on the way to where he stands: (price, team), each max as far as it could go
        self.load(b)

    def load(self, b):
        """a base from the middle of an auction (after a backup was put back): its position is the start"""
        # (the room keeps a plain bid among the maxes as well, with its amount and its moment: here it's a bid and no more)
        plain = {(e['t'], e['p'], e['a'], e['at']) for e in b.get('log') or [] if e['k'] in ('open', 'bid', 'cm') and e.get('a') and e.get('p')}
        chosen = lambda t, p, m: [m['a'], m['at']] if m and (t, p, m['a'], m['at']) not in plain else None
        for p in self.pool.values():        # (the room's words for the commissioner's own changes: hand = a player added, hh = a hometown team set)
            p['added'], p['hand'] = p.get('hand'), p.get('hh')
        for t, ms in b['maxes'].items():
            for p, m in ms.items():
                if chosen(t, p, m):
                    self.maxes[(t, p)] = chosen(t, p, m)
        for c in self.calls.values():
            c['own'] = c['a'] if c.get('a') and c['a'] != dict(map(tuple, c['opts'])).get(c['pick']) else None           # (a salary the commissioner typed for him)
        for l in b['lots']:
            x = Lot(l['id'], l['pid'], l['nomBy'], l['by'], l['bid'], l['ends'])
            x.tok, x.since, x.spent = l['nomBy'] if not l.get('noTok') else None, l.get('_from') or l.get('leadAt', 0), bool(l.get('noTok'))
            for u in l.get('_u') or []:
                pre, post = u['pre'], u.get('post') or {}
                had = {(t, l['pid']): (chosen(t, l['pid'], pre[t]), chosen(t, l['pid'], post.get(t))) for t in pre if pre[t] != post.get(t)}
                x.back.append({'g': 'before %d' % u['g'], 'bid': u['bid'], 'by': u['by'], 'ends': u['ends'], 'since': u.get('_from') or u.get('leadAt', 0),
                               'maxes': {k: a for k, (a, _) in had.items()}, 'set': {k: b for k, (_, b) in had.items()}})
            self.lots.append(x)
        for d in b['done']:
            self.sales.append({'id': d['id'], 'pid': d['pid'], 'by': d['by'], 'bid': d['bid'], 'pay': d['pay'], 'term': d['term'],
                               'at': d['soldAt'], 'off': bool(d.get('ret') or d.get('void')), 'tok': d.get('tok'), 'nom': d.get('nomBy'), 'to': d.get('to'),
                               'owed': d.get('owe'), 'spent': bool(d.get('cm') or d.get('noTok'))})        # (spent: entered by hand, or put up without a nomination)
        for x in b.get('trades') or []:
            one, two = x['t']
            sale = lambda p: ([None] + [(s['id'], s['at']) for s in self.sales if s['pid'] == p and s['at'] <= x['at']])[-1]
            self.trades.append({'id': x['id'], 't': x['t'], 'cap': x['cap'], 'on': not x.get('u'),
                                'moves': [(m['p'], t, to, sale(m['p']) if m.get('w') else None) for t, to, ms in ((one, two, x['mv'][0]), (two, one, x['mv'][1])) for m in ms]})
        if b.get('lastAt'):
            self.closes = {'at': b['lastAt']['at'], 'end': b['lastAt']['end']}
        self.queues = json.loads(json.dumps(b.get('nq') or {}))      # (these can be there before the opening too)
        self.last = b.get('lastT')        # the last team that had a turn
        if b.get('last'):
            self.closing = {'end': b['last']['end'], 'on': self.last if b['last'].get('t') else None}
        if b.get('turn'):
            self.turn = {'t': self.order[b['turn']['i']], 'ends': b['turn'].get('ends') or 0}
        self.wait = b.get('wait') or False
        self.quiet, self.empty = b.get('idle') or 0, b.get('dry') or 0      # (when the wait of an empty board is over)
        if b.get('paused'):
            p = b['paused']
            self.paused = {'at': p['at'], 'lots': dict(p['rem']), 'turn': p.get('turn') or 0,
                           'back': {(l.id, u['g']): max(0, self.nights.between(p['at'], u['ends'])) for l in self.lots for u in l.back}}

    # ---- money
    def caps_on(self, t):
        return bool(self.set['caps']) and bool(self.teams[t].get('cap'))

    def budget(self, t):
        """the first season's cap, plus traded cap, minus the contracts it has and dead cap"""
        x = self.teams[t]
        if not self.caps_on(t):
            return x['budget']
        c = x['cap']
        return self.set['caps'][0] + at(c['adj'], 0) - at(c['com'], 0)

    def years(self, bid):
        """the winning bid sets the years: the last band it reaches"""
        bands = sorted(self.set['bands'])
        y = bands[0][2]
        for lo, _, n in bands:
            if bid >= lo:
                y = n
        return y

    def pay(self, t, pid, bid):
        """the hometown team pays 10% less than its bid, never under the lowest salary after the discount"""
        if self.pool[pid].get('htd') == t:
            return self.less(bid)
        return bid

    def less(self, bid):
        if self.set['htdPct']:
            less = (bid * (100 - self.set['htdPct']) * 2 + 100) // 200          # to the nearest $0.01M
            return min(bid, max(less, self.set['minSalary']))
        return bid

    def deals(self, t, skip=None):
        """(what a season, years) of everyone t has from the auction (won, or come to it in a trade) or leads"""
        return ([(s['pay'], s['term']) for s in self.sales if holder(s) == t and not s['off']] +
                [(self.pay(t, l.pid, l.bid), self.years(l.bid)) for l in self.lots if l.by == t and l is not skip])

    def money(self, t, skip=None):
        return self.budget(t) - sum(p for p, _ in self.deals(t, skip))

    def left(self, t, skip=None):
        return self.teams[t]['spots'] - len(self.deals(t, skip))

    def room(self, t, k, skip=None):
        """what is left of season k's cap"""
        if k == 0:
            return self.money(t, skip)
        c = self.teams[t]['cap']
        return self.set['caps'][k] + at(c['adj'], k) - at(c['com'], k) - sum(p for p, y in self.deals(t, skip) if y > k)

    def rooms(self, t):
        """what is left of each season's cap (the later ones only where they bind)"""
        n = len(self.set['caps']) if self.caps_on(t) and self.set['futureCap'] == 'block' else 1
        return [self.room(t, k) for k in range(n)]

    def over(self, t):
        """the seasons whose cap t is over"""
        return {k for k, x in enumerate(self.rooms(t)) if x < 0}

    def worse(self, t, before):
        """is t over a season's cap by more than before?"""
        return any(x < min(0, was) for x, was in zip(self.rooms(t), before))

    def books(self, t, skip=None):
        """t's open spots, what it can pay for one more (the minimum kept for each other spot), and the room in the later seasons that bind"""
        s, left = self.set, self.left(t, skip)
        later = range(1, len(s['caps'])) if s['futureCap'] == 'block' and self.caps_on(t) else []
        # (a hometown player t leads for less than the minimum bid: outbid on him, his spot needs the whole minimum again)
        # (in an auction from before that rule, which has no 'outbid' setting either, it never was)
        back = sum(max(0, s['minBid'] - self.pay(t, l.pid, l.bid)) for l in self.lots if l.by == t and l is not skip) if s.get('outbid') else 0
        return left, self.money(t, skip) - (s['minBid'] * (left - 1) + back if s['reserve'] else 0), [self.room(t, k, skip) for k in later]

    def fits(self, t, pid, bid, skip=None, books=None, rules=True):
        """may t bid this much on him? (skip: the player himself, when t leads him already; rules off: it only has to be able to pay)"""
        s, (left, top, later) = self.set, books or self.books(t, skip)
        if left < 1 or (rules and (bid % s['unit'] or (s['maxBid'] and bid > s['maxBid']))):
            return False
        p = self.pay(t, pid, bid) if pid else bid
        return p <= top and all(p <= x for x in later[:self.years(bid) - 1])

    def most(self, t, pid=None, skip=None):
        """can bid up to: the highest bid that fits"""
        s, u = self.set, self.set['unit']
        books = left, top, _ = self.books(t, skip)
        if left < 1 or top <= 0:
            return 0
        top = top * 100 // max(1, 100 - s['htdPct']) + 2 if pid else top
        if s['htdPct'] >= 100 and pid:
            top = 10 ** 6
        if s['maxBid']:
            top = min(top, s['maxBid'])
        # each number of years is a stretch of prices in which what fits runs from the bottom up to some price
        lows = sorted(set([0] + [b[0] for b in s['bands']]))
        for lo, hi in reversed(list(zip(lows, lows[1:] + [10 ** 9]))):
            a, b = -(-max(lo, 1) // u), min(hi - 1, top) // u
            if b < a or not self.fits(t, pid, a * u, skip, books):
                continue
            while a < b:
                m = (a + b + 1) // 2
                if self.fits(t, pid, m * u, skip, books):
                    a = m
                else:
                    b = m - 1
            return a * u
        return 0

    def step(self, bid):
        """how much more the next bid has to be"""
        s = self.set['step']
        for lo, more in sorted(self.set['stepTiers']):
            if bid >= lo:
                s = max(s, more)
        return s

    def next(self, bid):
        u = self.set['unit']
        return -(-(bid + self.step(bid)) // u) * u

    # ---- who leads, and at what price
    def lot(self, id):
        for l in self.lots:
            if l.id == id:
                return l
        raise No('no such player up')

    def lot_of(self, pid):
        return next((l for l in self.lots if l.pid == pid), None)

    def sale_of(self, pid):
        return next((s for s in self.sales if s['pid'] == pid and not s['off']), None)

    def reach(self, t, l):
        """how far t's private max goes on this player right now: only as far as it can pay"""
        m = self.maxes.get((t, l.pid))
        if not m:
            return 0
        u = self.set['unit']
        return min(m[0] // u * u, self.most(t, l.pid, l if l.by == t else None))

    def passed(self, l, *bids):
        self.way.setdefault(l.id, set()).update(bids)

    def fight(self, l, now):
        """the maxes bid against each other: only as high as it takes to lead (one step over the next best), up to the max; of two
        equal maxes the one set first leads. Everyone whose max goes over the price they start from is in it: with maxes of $1.7M and $1.1M
        waiting for a player put up at $1.0M, the first leads at $1.2M, the same as when the second had bid his $1.1M by hand"""
        moved, start = False, l.bid
        self.passed(l, (l.bid, l.by), *((self.reach(t, l), t) for t in self.teams if (t, l.pid) in self.maxes))
        while True:
            mine = max(l.bid, self.reach(l.by, l))
            m = self.maxes.get((l.by, l.pid))
            mine_at = m[1] if m and m[0] >= l.bid else l.since
            if mine == l.bid:           # (the bid he leads with stands, whatever he does with his max)
                mine_at = min(mine_at, l.since)
            best = None
            for t in self.teams:
                if t == l.by:
                    continue
                r = self.reach(t, l)
                if r > start or (r == l.bid and self.maxes.get((t, l.pid), [0, 1e99])[1] < mine_at and r == mine):
                    k = (-r, self.maxes[(t, l.pid)][1])
                    if best is None or k < best[0]:
                        best = (k, t, r)
            if not best:
                if mine > l.bid:    # (he leads over a max as high as his bid: that place is his, whatever he does with his own max or his money afterwards)
                    l.since = min([l.since] + [self.maxes[(t, l.pid)][1] for t in self.teams if t != l.by and (t, l.pid) in self.maxes and self.reach(t, l) == l.bid])
                return moved
            _, t, r = best
            if r > mine or (r == mine and self.maxes[(t, l.pid)][1] < mine_at):
                price, who = min(r, self.next(mine)) if r > mine else r, t
            else:
                price, who = min(mine, self.next(r)) if mine > r else mine, l.by
            if (price, who) == (l.bid, l.by):
                return moved
            l.bid, l.by, l.since, moved = price, who, self.maxes[(who, l.pid)][1], True         # (only a max gets anybody here)
            if who != t:
                # the challenger is beaten: nobody else can go higher than he did
                return moved

    def settle(self, now, just=None):
        """every waiting max that can bid does, until nothing moves (a team outbid on one player has money for another again).
        just: the player somebody just bid on. By the setting, the maxes on him answer before any other, or the clock that ends first decides"""
        # "bids closed overnight": the maxes answer in the morning, first on the players the commissioner bid on that night, each in the place of
        # the first bid on him; then the clock that ends first
        if self.status != 'live' or self.paused:
            return
        same, first = self.set.get('outbid') == 'same', self.wait if isinstance(self.wait, list) else []
        if same and just and just not in first:
            first = first + [just]
        self.wait = self.nights.asleep(now) and not self.set['sleepBids'] and (first or True)
        if self.wait:
            return
        for _ in range(200):
            any_ = False
            for l in sorted(self.lots, key=lambda l: (first.index(l.id) if same and l.id in first else len(first), l.ends, l.id)):       # (the one that ends first has first call on the money)
                snap = (l.bid, l.by, l.since)
                if self.fight(l, now):
                    any_ = True
                    self.passed(l, (l.bid, l.by))
                    self.changed(l, now, snap)
            if not any_:
                return

    def new_move(self):
        self.g += 1
        self.set_in = {}

    def changed(self, l, now, was):
        """a new high bid (one move counts once, however many bids it set off): remember what an undo goes back to; the clock"""
        if l.back and l.back[-1]['g'] == self.g:
            return
        l.back.append({'g': self.g, 'bid': was[0], 'by': was[1], 'ends': l.ends, 'since': was[2], 'maxes': self.set_in, 'set': {k: self.maxes.get(k) for k in self.set_in}})
        self.extend(l, now)

    def made_at(self, t, pid, now):
        """of two equal bids the one made first leads, whatever the machine's clock said: a new one counts after those already there"""
        there = [m[1] for (o, p), m in self.maxes.items() if p == pid and o != t] + [l.since for l in self.lots if l.pid == pid and l.by != t]
        return max([now] + [w + 1 for w in there])

    def set_max(self, t, pid, amt, now):
        self.set_in.setdefault((t, pid), self.maxes.get((t, pid)))
        if self.maxes.get((t, pid), [None])[0] != amt:          # (the same max sent again was still made when it was made)
            self.maxes[(t, pid)] = [amt, self.made_at(t, pid, now)]

    def extend(self, l, now):
        """a new high bid leaves at least so long on the clock, or adds so long to it (up to the most a clock can hold)"""
        s, N = self.set, self.nights
        ext = s['extSecs'] * 1000
        if s['extMode'] == 'add':
            if not ext:
                return
            has = max(0, N.between(now, l.ends))
            new = has + ext
            if s['extMax']:
                new = max(has, min(new, s['extMax'] * 1000))
            l.ends = N.add(now, new)
        else:
            l.ends = max(l.ends, N.add(now, ext))

    # ---- nominations
    def full(self):
        return bool(self.set['maxLots']) and len(self.lots) >= self.set['maxLots']

    def can_put_up(self, t):
        """an open spot, and enough to open at the minimum on somebody (with a little less, on its own hometown player)"""
        low = self.set['minBid']
        return self.left(t) >= 1 and (self.most(t) >= low or any(p.get('htd') == t and self.most(t, i) >= low and self.free(i) for i, p in self.pool.items()))

    def free(self, pid):
        return pid in self.pool and not self.pool[pid].get('out') and not self.lot_of(pid) and not self.sale_of(pid)

    def give_tok(self, t):
        if t is None or t not in self.tok:
            return
        if self.owe.get(t):
            self.owe[t] -= 1
        else:
            self.tok[t] += 1

    def put_up(self, t, pid, amt, now, mx=None, cm=False):
        self.n += 1
        self.empty = 0
        l = Lot('L%d' % self.n, pid, t, t, amt, self.nights.add(now, self.set['openSecs'] * 1000))
        l.since = self.made_at(t, pid, now)
        self.lots.append(l)
        self.passed(l, (amt, t))
        if mx:
            self.set_max(t, pid, mx, now)        # (none sent: the one he set before still counts)
            self.set_in = {}                     # it goes with the opening bid, which an undo leaves alone
        if self.set['nomMode'] == 'tokens':
            if self.tok[t] < 1:
                l.tok, l.spent = None, True     # the commissioner put him up for a team with none left: nothing to give back
            self.tok[t] = max(0, self.tok[t] - 1)
        else:
            l.tok = None
            self.quiet = 0
            if self.turn and self.turn['t'] == t:
                self.next_turn(t, now)
            elif self.turn:
                self.turn['ends'] = self.turn_ends(now)     # the commissioner put him up for another team: the turn stays, with its whole time (OPEN)
        return l

    def next_turn(self, after, now):
        """the next team in the order that can put somebody up"""
        if self.closing:
            self.turn = None
            return
        i = self.order.index(after) if after in self.order else -1
        n = len(self.order)
        for k in range(1, n + 1):
            t = self.order[(i + k) % n]
            if self.can_put_up(t):
                self.turn, self.last = {'t': t, 'ends': self.turn_ends(now)}, t
                if self.paused:
                    self.paused['turn'] = 0
                return
        self.turn = None

    def turn_ends(self, now):
        return self.nights.add(now, self.set['nomSecs'] * 1000) if self.set['nomSecs'] and not self.full() and not self.paused else 0

    # ---- time passing
    def tick(self, now):
        if self.status == 'setup' and self.set['startAt'] and now >= self.set['startAt'] and not self.paused:
            self.start(now)         # (and the queues act right away)
        if self.status != 'live' or self.paused:
            return
        if self.wait and not self.nights.asleep(now):
            self.new_move()
            self.settle(now)
        self.run(now)

    def run(self, now):
        """clocks that have run out, turns that have, queues that can act"""
        for _ in range(10000):
            if self.paused:                 # (a round of turns went by with nobody put up: no queue acts either until the auction is resumed)
                return
            due = sorted((l for l in self.lots if l.ends <= now), key=lambda l: (l.ends, l.id))         # (OPEN: which of two that end in the same second)
            if self.closes and self.closes['at'] <= now and not (due and due[0].ends <= self.closes['at']):
                self.close(self.closes['end'])      # its time has come: whoever was sold by then is, and no turn or queue acts any more
                continue
            if due:
                self.new_move()
                self.sell(due[0], now)
                self.settle(now)
                continue
            if self.closing:                # the last players: nobody puts anyone up, and with the last one sold it can be over
                if self.closing['end'] and not self.lots:
                    self.over_now()
                return
            if self.turns(now) or self.queue(now):
                continue
            self.empty_board(now)
            return

    def sell(self, l, now):
        self.lots.remove(l)
        self.quiet = 0
        p = self.pay(l.by, l.pid, l.bid)
        self.sales.append({'id': l.id, 'pid': l.pid, 'by': l.by, 'bid': l.bid, 'pay': p, 'term': self.years(l.bid), 'at': l.ends, 'off': False,
                           'tok': None, 'nom': l.nom, 'lot': l})
        for t in self.teams:
            self.maxes.pop((t, l.pid), None)
        if self.set['nomMode'] == 'tokens' and l.tok is not None:
            to = l.by if self.set['tokenTo'] == 'winner' else l.tok
            self.sales[-1]['owed'] = to if self.owe.get(to) else None       # (it goes to settle a nomination the team owes: with the sale reopened it owes it again)
            self.sales[-1]['tok'] = None if self.owe.get(to) else to
            self.give_tok(to)

    def turns(self, now):
        if self.set['nomMode'] != 'turns' or self.paused:
            return False
        if self.turn is None:
            # nobody could: turns go on by themselves, after the last team that had one, as soon as a team has room again
            self.next_turn(self.last, now)
            return self.turn is not None
        if self.skip_turn(now):
            return True
        t = self.turn['t']
        # with the board full the team on the clock can't put anybody up: its time stands still, and starts when a place is free
        if self.full() or not self.set['nomSecs']:
            self.turn['ends'] = 0
        elif not self.turn['ends']:
            self.turn['ends'] = self.turn_ends(now)
        if self.turn['ends'] and self.turn['ends'] <= now and not self.full():
            if self.from_queue(t, now, ('now', 'late')):
                return True
            self.let_go_by(t, now)
            return True
        return False

    def skip_turn(self, now):
        """a team with no open spot or no money to open a bid doesn't hold the turn"""
        if self.set['nomMode'] != 'turns' or not self.turn or self.can_put_up(self.turn['t']):
            return False
        self.next_turn(self.turn['t'], now)
        return True

    def agree_turn(self, t, now):
        """the turn of a team that can't use it goes on at once or a second later, by the clock: both are right"""
        if self.turn and self.turn['t'] != t:
            self.skip_turn(now)

    def let_go_by(self, t, now):
        """a turn passed or run out: when every team that could has let it go by and nobody is up, the auction pauses"""
        self.quiet += 1
        self.next_turn(t, now)
        if not self.lots and self.turn and self.quiet >= sum(1 for x in self.order if self.can_put_up(x)):
            self.quiet = 0
            self.pause(now)

    def queue(self, now):
        if self.set['nomMode'] == 'turns':
            return bool(self.turn) and self.from_queue(self.turn['t'], now, ('now',))
        return any([self.from_queue(t, now, ('now',)) for t in self.order if self.tok.get(t, 0) > 0])       # one each, in the order of the turns

    def from_queue(self, t, now, when):
        q = self.queues.get(t)
        if not q or q['on'] not in when or self.full() or not self.can_put_up(t) or (self.nights.asleep(now) and not self.set['sleepBids']):
            return False
        for it in list(q['items']):
            if not self.free(it['pid']):
                continue
            amt = max(it.get('amt') or 0, self.set['minBid'])
            if not self.fits(t, it['pid'], amt):
                continue
            q['items'].remove(it)
            self.new_move()
            self.put_up(t, it['pid'], amt, now)
            self.settle(now)
            return True
        return False

    def empty_board(self, now):
        """nominations that go to the winner: a board empty as long as a new high bid leaves (an hour at most) gives every team with
        an open spot and none left one"""
        s = self.set
        got = [t for t in self.teams if not self.tok[t] and self.can_put_up(t)]
        if s['nomMode'] != 'tokens' or s['tokenTo'] != 'winner' or not s['nomPerTeam'] or self.lots or not got or not self.n:
            self.empty = 0
        elif not self.empty:
            self.empty = self.nights.add(now, min(self.back_secs(), 3600) * 1000)
        elif now >= self.empty:
            for t in got:
                self.tok[t] += 1
            self.empty = 0

    def back_secs(self):
        """what a new high bid leaves on a clock (a new player's time where that is nothing)"""
        return self.set['extSecs'] or self.set['openSecs']

    def pause(self, now):
        self.paused = {'at': now, 'lots': {l.id: max(0, self.nights.between(now, l.ends)) for l in self.lots},
                       'back': {(l.id, b['g']): max(0, self.nights.between(now, b['ends'])) for l in self.lots for b in l.back},
                       'turn': max(0, self.nights.between(now, self.turn['ends'])) if self.turn and self.turn['ends'] else 0}

    def start(self, now):
        self.status = 'live'
        self.empty = 0
        if self.closes and self.closes['at'] <= now:
            self.closes = None              # opened after the time set for the last players: that time is off
        for c in self.calls.values():
            if c.get('pick') is None:
                self.set_call(c, c['proj'] if self.set['callsDef'] == 'proj' else 0)
        for t in self.teams:
            self.tok[t] = self.set['nomPerTeam']
        if self.set['nomMode'] == 'turns':
            self.next_turn(self.order[-1], now)

    # ---- contract calls
    def call_cost(self, c, y, own=None):
        """what a call puts on the books each season, and the spot it takes"""
        if not y:
            return [], 0
        if y == -1:
            return [0], 0
        p = own if own is not None else dict(map(tuple, c['opts'])).get(y)
        return [p] * y, 1

    def set_call(self, c, y, own=None):
        x = self.teams[c['t']]
        old = self.call_cost(c, c['pick'], c.get('own')) if c.get('pick') is not None else (c['base']['c'], c['base']['sp'])
        new = self.call_cost(c, y, own) if y is not None else (c['base']['c'], c['base']['sp'])
        if x.get('cap'):
            com = x['cap']['com']
            while len(com) < max(len(old[0]), len(new[0])):
                com.append(0)
            for k in range(len(com)):
                com[k] += at(new[0], k) - at(old[0], k)
        if not self.caps_on(c['t']):
            x['budget'] -= at(new[0], 0) - at(old[0], 0)
        x['spots'] += old[1] - new[1]
        rows = (x.get('cap') or {}).get('sheet')
        if rows is not None and y is not None:      # on his team's cap sheet with the years he's kept for, off it when he's let go or not graduated ($0 in the minors)
            rows[:] = [r for r in rows if r.get('id') != c['id']] + ([{'id': c['id'], 'c': list(new[0]), 'ct': ''}] if y > 0 else [])
        c['pick'], c['own'] = y, own
        self.in_pool(c)

    def in_pool(self, c):
        """a player let go is up for auction (his team keeps its hometown discount); one kept isn't"""
        y = c.get('pick')
        gone = c['proj'] == 0 if y is None else y == 0
        if gone:
            if c['id'] not in self.pool or self.pool[c['id']].get('out'):       # (one HQ lists as free already comes as HQ has him)
                self.pool[c['id']] = dict({'id': c['id'], 'n': c.get('n'), 'htd': c.get('htd') or None}, **({'hand': 1} if c.get('hand') else {}))
        else:
            self.pool.pop(c['id'], None)
            self.forget(c['id'])

    def forget(self, pid):
        """nobody can bid on him any more: the maxes on him go"""
        for t in self.teams:
            self.maxes.pop((t, pid), None)

    # ---- the moves
    def apply(self, r):
        """(did it count, why not)"""
        now, by, a = r['at'], r.get('by') or {}, r['a']
        self.new_move()
        try:
            f = getattr(self, 'do_' + a['type'].replace('.', '_'), None)
            if not f:
                raise No('no such move')
            if a['type'].startswith('cm.') and not by.get('c'):
                raise No('commissioner only')
            f(a, by, now)
        except No as e:
            return False, str(e)
        if self.status == 'live' and not self.paused:
            self.settle(now)
        return True, ''

    def move(self, r):
        """one line of the record: a move, or the clock"""
        if r.get('tick'):
            self.tick(r['at'])
            return True, ''
        return self.apply(r)

    def open_now(self, now):
        if self.status != 'live':
            raise No('not running')
        if self.paused:
            raise No('paused')

    def awake(self, now):
        if self.nights.asleep(now) and not self.set['sleepBids']:
            raise No('no bids overnight')

    def do_chat(self, a, by, now):
        pass

    def do_cm_entered(self, a, by, now):
        pass

    def money_ok(self, amt):
        if not isinstance(amt, int) or amt <= 0 or amt % self.set['unit']:
            raise No('not an amount')
        if self.set['maxBid'] and amt > self.set['maxBid']:
            raise No('over the most anyone can bid')

    def bid(self, t, l, amt, now, mx=None, cm=False):
        if not cm:          # OPEN: the commissioner can bid for a team in the hours the room takes no bids
            self.awake(now)
        if l.ends <= now:
            raise No('his clock has run out')
        self.money_ok(amt)
        if mx is not None:
            self.money_ok(mx)
            if mx < amt:
                raise No('a max under the bid')
        if l.by == t:
            raise No('leads already')
        if amt < self.next(l.bid):
            raise No('under the next bid')
        if not self.fits(t, l.pid, amt):
            raise No('over what it can bid')
        was = (l.bid, l.by, l.since)
        l.since = self.made_at(t, l.pid, now)
        l.bid, l.by = amt, t
        if mx and mx > amt:
            self.set_max(t, l.pid, mx, now)
        elif (t, l.pid) in self.maxes and (amt > self.maxes[(t, l.pid)][0] or (mx and mx < self.maxes[(t, l.pid)][0])):      # a bid over its own max: that max is used up (and one no higher than the bid it comes with is just the bid)
            self.set_in.setdefault((t, l.pid), self.maxes.pop((t, l.pid)))
        self.changed(l, now, was)
        self.settle(now, l.id)

    def do_bid(self, a, by, now):
        self.open_now(now)
        l = self.lot(a['lot'])
        if a.get('pid') not in (None, l.pid):
            raise No('meant for somebody else')
        self.bid(by['t'], l, a['amt'], now, a.get('max') or None)

    def do_cm_bid(self, a, by, now):
        self.open_now(now)
        self.bid(a['team'], self.lot(a['lot']), a['amt'], now, cm=True)

    def do_max(self, a, by, now):
        t, pid, amt = by['t'], a['pid'], a['amt']
        if pid not in self.pool or self.pool[pid].get('out'):
            raise No('not in the pool')
        if self.sale_of(pid):
            raise No('sold')
        l = self.lot_of(pid)
        if l and not (a.get('auto') and not amt):       # (the server takes a computer's maxes off when its team's manager signs in, also in a pause)
            self.open_now(now)
            self.awake(now)
            if l.ends <= now:
                raise No('his clock has run out')
        if not amt:
            self.set_in.setdefault((t, pid), self.maxes.get((t, pid)))
            self.maxes.pop((t, pid), None)
            return
        self.money_ok(amt)
        if not l and amt < self.set['minBid']:
            raise No('under the minimum')
        if l and l.by == t and amt < l.bid:
            raise No('under his own bid')
        if l and l.by != t and amt < self.next(l.bid):
            raise No('under the next bid')
        if l and l.by == t and amt == l.bid and (t, pid) not in self.maxes:
            return                  # (a max no higher than the bid it already made is just that bid: an undo of the bid takes it back)
        self.set_max(t, pid, amt, now)

    def do_cm_max(self, a, by, now):
        """the commissioner enters a max for a team whose manager phones in: on a player who is up, by the rules of that team's own"""
        l = self.lot(a['lot'])
        if a.get('pid') not in (None, l.pid):
            raise No('meant for somebody else')
        if a['team'] not in self.teams:
            raise No('no such team')
        self.do_max({'pid': l.pid, 'amt': a['amt']}, {'t': a['team']}, now)

    def do_nominate(self, a, by, now, cm=False):
        t, pid, amt, mx = a['team'] if cm else by['t'], a['pid'], a['amt'], a.get('max') or None
        self.open_now(now)
        if not cm:
            self.awake(now)
        if not self.free(pid):
            raise No('not free')
        if self.full():
            raise No('the board is full')
        if not cm:
            if self.closing or (self.closes and now >= self.closes['at']):
                raise No('the last players were called')
            if self.set['nomMode'] == 'tokens' and self.tok[t] < 1:
                raise No('no nominations left')
            if self.set['nomMode'] == 'turns' and (not self.turn or self.turn['t'] != t):
                raise No('not its turn')
        self.money_ok(amt)
        if amt < self.set['minBid']:
            raise No('under the minimum')
        if mx is not None:
            self.money_ok(mx)
            if mx < amt:
                raise No('a max under the bid')
        if not self.fits(t, pid, amt):
            raise No('over what it can bid')
        self.put_up(t, pid, amt, now, mx, cm)
        self.settle(now)

    def do_cm_nominate(self, a, by, now):
        self.do_nominate(a, by, now, True)

    def do_pass(self, a, by, now):
        self.open_now(now)
        self.awake(now)
        if self.set['nomMode'] != 'turns' or not self.turn or self.turn['t'] != by['t']:
            raise No('not its turn')
        self.let_go_by(by['t'], now)

    def do_queue(self, a, by, now):
        items = {}          # each player once; one who is sold already isn't kept
        for it in a.get('items') or []:
            if it['pid'] not in self.pool:
                if it['pid'] in self.calls:
                    continue
                raise No('nobody by that name')
            if it['pid'] in items or self.sale_of(it['pid']):
                continue
            if it.get('amt') is not None:
                self.money_ok(it['amt'])
                if it['amt'] < self.set['minBid']:
                    raise No('under the minimum')
            items[it['pid']] = {'pid': it['pid'], 'amt': it['amt'] if it.get('amt') != self.set['minBid'] else None} if it.get('amt') else {'pid': it['pid']}
        on = a.get('on') or ''
        if a.get('was'):        # sent by a device that may be behind: it says what it had, and only what it changed counts
            on, items = self.both(self.queues.get(by['t']) or {'on': '', 'items': []}, a['was'], on, items)
            if len(items) > 100:
                raise No('over 100')
        self.queues[by['t']] = {'on': on, 'items': list(items.values())}

    def both(self, there, had, on, mine):
        """a queue changed on two devices: (the switch, the players) with both changes in it"""
        a, b = {x['pid']: x for x in there['items']}, {x['pid']: x for x in had['items']}
        out = {}
        moved = [p for p in mine if p in b] != [p for p in b if p in mine]      # this one changed the order
        for p in (list(mine) if moved else [q for q in a if q in mine] + [q for q in mine if q not in a]):
            if p in b and p not in a:
                continue                                                        # the other one took him out
            same = p in a and p in b and (mine[p].get('amt') or 0) == (b[p].get('amt') or 0)
            out[p] = a[p] if same else mine[p]
        extra = {p: a[p] for p in a if p not in b and p not in mine}            # the other one put him in
        if moved:
            out.update(extra)
        else:
            out = {p: (out.get(p) or extra.get(p)) for p in [q for q in a if q in out or q in extra] + [q for q in out if q not in a]}
        return there['on'] if on == (had.get('on') or '') else on, out

    # ---- the commissioner
    def do_cm_start(self, a, by, now):
        if self.status != 'setup':
            raise No('running already')
        if not a.get('force') and any(c.get('pick') is None for c in self.calls.values()):
            raise No('calls not made')
        self.start(now)

    def do_cm_pause(self, a, by, now):
        if self.status == 'done':
            raise No('over')
        if self.paused:
            raise No('paused already')
        self.pause(now)             # (after an outage the pause is written down for the moment the server went away)

    def do_cm_resume(self, a, by, now):
        if not self.paused:
            raise No('not paused')
        p, self.paused, least = self.paused, None, (a.get('minSecs') or 0) * 1000
        self.quiet, self.empty = 0, 0             # another round; and the wait of an empty board starts again (OPEN)
        for l in self.lots:
            l.ends = self.nights.add(now, max(p['lots'].get(l.id, 0), least))
            for b in l.back:
                b['ends'] = self.nights.add(now, p['back'].get((l.id, b['g']), 0))
        if self.closes and now >= self.closes['at'] and self.status == 'live':
            self.close(self.closes['end'])      # the time set for the last players went by in the pause: it counts from now
        if self.turn:
            self.turn['ends'] = self.nights.add(now, max(p['turn'], min(least, self.set['nomSecs'] * 1000))) if p['turn'] else self.turn_ends(now)

    def do_cm_end(self, a, by, now):
        if self.status != 'live':
            raise No('not running')
        if self.lots:
            raise No('players still up')
        self.over_now()

    def over_now(self):
        self.status, self.turn, self.paused, self.quiet, self.closes = 'done', None, None, 0, None

    def close(self, end):
        """the last players are called: by the commissioner, or because the time set for it has come"""
        self.closing = {'end': end, 'on': self.closing['on'] if self.closing else self.turn and self.turn['t']}
        self.turn = self.closes = None

    def do_cm_last(self, a, by, now):
        """"Last players": no team, queue or turn puts anybody up any more; the ones up run on, and with the last one sold the auction is over
        (end 0: it stays open). off: teams can again, and the team that was on the clock is on it again"""
        if self.status != 'live':
            raise No('not running')
        if a.get('off'):
            if not self.closing:
                raise No('not called')
            on, self.closing, self.quiet, self.empty = self.closing['on'], None, 0, 0
            if self.set['nomMode'] == 'turns':
                self.next_turn(self.order[self.order.index(on) - 1] if on else self.last, now)
            return
        end = 0 if a.get('end') == 0 else 1
        if self.closing and self.closing['end'] == end:
            raise No('nothing changed')
        self.close(end)

    def do_cm_lastat(self, a, by, now):
        """"Last players" at a time: set, changed, or taken back (off)"""
        if self.status == 'done':
            raise No('over')
        if self.closing:
            raise No('called already')
        if a.get('off'):
            if not self.closes:
                raise No('no time set')
            self.closes = None
            return
        to, new = a.get('to'), {'at': a.get('to'), 'end': 0 if a.get('end') == 0 else 1}
        opens = self.set['startAt'] if self.status == 'setup' else 0
        if not isinstance(to, int) or to <= now or to > max(now, opens) + 90 * 86400000:
            raise No('not a time in the next 90 days (or in the 90 after it opens)')
        if opens and to <= opens:
            raise No('before the auction opens')
        if self.closes == new:
            raise No('nothing changed')
        self.closes = new

    def do_cm_reopenAuction(self, a, by, now):
        if self.status != 'done':
            raise No('not over')
        self.status = 'live'
        self.empty = 0
        if self.closing:
            self.closing['end'] = 0         # put right what has to be: still nobody new, and not over again at once
        if self.set['nomMode'] == 'turns':
            self.next_turn(self.last, now)

    def do_cm_undo(self, a, by, now):
        if a.get('trade') is not None:
            return self.take_back(a['trade'], a.get('force'))
        l = self.lot(a['lot'])
        if not l.back:
            raise No('nothing to undo')
        was, b = l.back[-1], (l.bid, l.by)
        l.bid, l.by = was['bid'], was['by']
        if l.by != b[1] and not self.fits(l.by, l.pid, l.bid, l, rules=False):
            l.bid, l.by = b
            raise No('the team before has used the money since')
        l.back.pop()
        l.since = was['since']
        # the clock goes back to what it was; nearly out, he keeps what a new high bid leaves (an hour at most, never more than he had)
        has = self.paused['lots'][l.id] if self.paused else self.nights.between(now, l.ends)
        old = self.paused['back'].get((l.id, was['g']), 0) if self.paused else max(0, self.nights.between(now, was['ends']) if was['ends'] > now else 0)
        least = self.back_secs() * 1000
        left = max(old, min(has, least, 3600000)) if old else least
        l.ends = was['ends'] if left == old and not self.paused else self.nights.add(now, left)
        if self.paused:
            self.paused['lots'][l.id] = left
        for (t, pid), m in was['maxes'].items():    # and the max set with it; the others stay, and may bid again
            if pid != l.pid or self.maxes.get((t, pid)) != was['set'].get((t, pid)):
                continue            # (one he has changed since stays)
            if m:
                self.maxes[(t, pid)] = m
            else:
                self.maxes.pop((t, pid), None)
        self.last_undo = l

    def do_cm_void(self, a, by, now):
        l = self.lot(a['lot'])
        self.lots.remove(l)
        self.maxes.pop((l.nom, l.pid), None)
        if self.turn:
            self.turn['ends'] = self.turn_ends(now)         # (OPEN: the team on the clock has its whole time again)
            if self.paused:
                self.paused['turn'] = 0
        if self.set['nomMode'] == 'tokens':
            self.give_tok(l.tok)

    def do_cm_clock(self, a, by, now):
        l = self.lot(a['lot'])
        if self.paused:
            self.paused['lots'][l.id] = a['secs'] * 1000
        else:
            l.ends = self.nights.add(now, a['secs'] * 1000)

    def sale(self, id):
        for s in self.sales:
            if s['id'] == id and not s['off']:
                return s
        raise No('no such sale')

    def fresh_clock(self, l, now):
        """a player back up for bids has what a new high bid leaves (OPEN; a new player's time where that is none)"""
        secs = self.set['extSecs'] or self.set['openSecs']
        l.ends = self.nights.add(now, secs * 1000)
        if self.paused:
            self.paused['lots'][l.id] = secs * 1000

    def do_cm_unsell(self, a, by, now):
        s = self.sale(a['lot'])
        if holder(s) != s['by']:
            raise No('traded away: the trade is taken back first')
        if a.get('how') == 'reopen':
            was = self.keep() if self.status == 'done' and a.get('open') else None
            if was:                 # (after the end, with open: the auction opens again in the same move. Refused, neither happens)
                self.do_cm_reopenAuction(a, by, now)
            if self.status != 'live':
                raise No('not running')
            l = s.get('lot')
            if not l:           # (sold before the file the referee starts from)
                l = Lot(s['id'], s['pid'], s.get('nom'), s['by'], s['bid'], 0)
                l.tok, l.spent = None, s.get('spent', False)
            l.id, l.by, l.bid, l.back = s['id'], s['by'], s['bid'], []        # (OPEN: the bids before the sale can't be undone any more)
            rooms, k = self.rooms(l.by), self.sales.index(s)
            self.sales.remove(s)
            self.lots.append(l)
            if self.worse(l.by, rooms) and not a.get('force'):      # (the discount or the years were changed since: he would cost more than he was sold for. OPEN: "anyway", which no page offers)
                self.lots.remove(l)
                self.sales.insert(k, s)
                if was:
                    self.back_to(was)
                raise No('it would cost the team more than it has')
            self.fresh_clock(l, now)
            self.empty = 0
            who = s['tok']
            if s.get('owed'):
                if self.tok[s['owed']] > 0:         # (he's one of its players up again: with one free as well it would have more than the number per team)
                    self.tok[s['owed']] -= 1
                else:
                    self.owe[s['owed']] = self.owe.get(s['owed'], 0) + 1
                l.tok = l.nom
            elif not who and self.set['nomMode'] == 'tokens' and s.get('nom') and not l.spent:        # (a sale from before a change to tokens counts as one up too)
                who = s['by'] if self.set['tokenTo'] == 'winner' else s['nom']
            if who:
                if self.tok[who] > 0:
                    self.tok[who] -= 1
                    l.tok = l.nom or who
                elif self.set['nomMode'] == 'tokens':
                    l.tok, l.spent = None, True         # (its team has spent it since: this sale gives none back, however often it closes)
        s['off'] = True
        self.pool[s['pid']].pop('out', None)

    def do_cm_fixsale(self, a, by, now):
        s = self.sale(a['lot'])
        if holder(s) != s['by']:
            raise No('traded away: the trade is taken back first')
        t, amt = a.get('team') or s['by'], s['bid'] if a.get('amt') is None else a['amt']
        if t == s['by'] and amt == s['bid']:
            raise No('nothing changed')
        s['off'] = True
        if not a.get('force') and (self.left(t) < 1 or amt > self.most(t, s['pid'])):
            s['off'] = False
            raise No('over what it can bid')
        self.n += 1
        self.sales.append({'id': 'L%d' % self.n, 'pid': s['pid'], 'by': t, 'bid': amt, 'pay': self.pay(t, s['pid'], amt), 'term': self.years(amt),
                           'at': now, 'off': False, 'tok': None, 'nom': s.get('nom'), 'spent': True})   # (the same team put him up: its max goes when he's reopened and taken down)
        if s['tok'] == s['by'] != t and self.set['nomMode'] == 'tokens' and self.set['tokenTo'] == 'winner' and self.tok[s['by']] > 0:
            self.tok[s['by']] -= 1          # the nomination the sale gave goes along
            self.give_tok(t)

    def do_cm_assign(self, a, by, now):
        t, pid, amt = a['team'], a['pid'], a['amt']
        if pid not in self.pool or self.sale_of(pid) or self.lot_of(pid):
            raise No('not free')
        if not a.get('force') and (self.left(t) < 1 or amt > self.most(t, pid)):
            raise No('over what it can bid')
        self.n += 1
        self.sales.append({'id': 'L%d' % self.n, 'pid': pid, 'by': t, 'bid': amt, 'pay': self.pay(t, pid, amt), 'term': self.years(amt), 'at': now,
                           'off': False, 'tok': None})
        self.pool[pid].pop('out', None)         # (one taken out by hand is in the pool again from here on, as he was: his call, made later, leaves him alone)
        for x in self.teams:
            self.maxes.pop((x, pid), None)

    def do_cm_turn(self, a, by, now):
        if self.status != 'live' or self.set['nomMode'] != 'turns' or self.closing:
            raise No('no turns')
        if not self.can_put_up(a['team']):
            raise No('it can\'t put anybody up')
        self.turn, self.quiet, self.last = {'t': a['team'], 'ends': self.turn_ends(now)}, 0, a['team']
        if self.paused:
            self.paused['turn'] = 0

    def do_cm_order(self, a, by, now):
        self.order = list(a['order'])

    def do_cm_team(self, a, by, now):
        """each part has to fit what the team has won and leads (its money always, its spots and a later season only when it gets worse)"""
        t, ask = a['team'], not a.get('force')
        x, was, changed = self.teams[t], json.dumps(self.teams[t]), False
        sheet = lambda: [[at(x['cap'].get(k) or [], i) for i in range(12)] for k in ('com', 'adj')] if x.get('cap') else None
        def no(why):
            self.teams[t] = json.loads(was)
            raise No(why)
        if a.get('spots') is not None and a['spots'] != x['spots']:
            old, x['spots'], changed = x['spots'], a['spots'], True
            if ask and self.left(t) < 0 and x['spots'] < old:
                no('it has won and leads more players than that')
        if a.get('cap'):
            rooms, old = self.rooms(t), sheet()
            x['cap'] = dict(x.get('cap') or {'com': [], 'adj': []}, **{k: list(a['cap'][k]) for k in ('com', 'adj') if a['cap'].get(k) is not None})
            if sheet() != old:
                changed = True
                if ask and (self.money(t) < 0 or self.worse(t, rooms + [0] * 12)):
                    no('it has won and leads more than that')
        if a.get('budget') is not None:
            changed = changed or a['budget'] != self.budget(t)
            if self.caps_on(t):
                put(x['cap']['adj'], 0, a['budget'] - self.budget(t))
            else:
                x['budget'] = a['budget']
            if ask and self.money(t) < 0:
                no('it has won and leads more than that')
        if a.get('tok') is not None and a['tok'] != self.tok[t]:
            self.tok[t], changed = a['tok'], True
            self.owe.pop(t, None)
        if a.get('name') and a['name'].strip() != x.get('name'):
            x['name'], changed = a['name'].strip(), True
        if not changed:
            raise No('nothing changed')

    def do_cm_pool(self, a, by, now):
        if a.get('add'):
            p = dict(a['add'])
            if self.free(p['id']) or self.lot_of(p['id']) or self.sale_of(p['id']) or p['id'] in self.calls:
                raise No('there already')
            self.pool[p['id']] = dict(p, added=1)
            return
        pid = a['pid']
        if pid not in self.pool:
            raise No('not in the pool')
        if self.sale_of(pid):
            raise No('sold')
        if self.lot_of(pid):
            raise No('up for bids')
        p = self.pool[pid]
        if 'htd' in a:
            if (p.get('htd') or None) == (a['htd'] or None):
                raise No('nothing changed')
            p['htd'], p['hand'] = a['htd'] or None, 1
            if pid in self.calls:
                self.calls[pid].update(htd=a['htd'] or None, hand=1)
        elif a.get('remove'):
            if p.get('out'):
                raise No('out already')
            p['out'] = 1
            self.forget(pid)
        elif a.get('restore'):
            if not p.get('out'):
                raise No('in already')
            p.pop('out')

    def do_cm_settings(self, a, by, now):
        old, p = self.set, a['patch']
        new = dict(old, **p)
        if new == old:
            raise No('nothing changed')
        if old['lockRules'] and self.status != 'setup' and not a.get('force') and any(new[k] != old.get(k) for k in p if k != 'name'):
            raise No('locked')
        lefts = {l.id: self.nights.between(now, l.ends) for l in self.lots}
        olds = [(b, self.nights.between(now, b['ends'])) for l in self.lots for b in l.back]
        lefts['turn'] = self.nights.between(now, self.turn['ends']) if self.turn and self.turn['ends'] else 0
        lefts['empty'] = max(0, self.nights.between(now, self.empty)) if self.empty else 0
        # (a team over this season's cap by its own contracts alone hasn't won or doesn't lead anybody yet: nothing to ask about)
        idle = {t for t in self.teams if not any(l.by == t for l in self.lots) and not any(not x['off'] and holder(x) == t for x in self.sales)}
        was = {t: self.over(t) for t in self.teams}
        self.set = new
        if not a.get('force') and any(self.over(t) - was[t] - ({0} if t in idle else set()) for t in self.teams):
            self.set = old
            raise No('over the cap')
        if 'sleep' in p:
            self.nights = Nights(new['sleep'])
            if not self.paused:
                for l in self.lots:
                    l.ends = self.nights.add(now, lefts[l.id])
                for b, left in olds:
                    b['ends'] = self.nights.add(now, left)
                if lefts['turn']:
                    self.turn['ends'] = self.nights.add(now, lefts['turn'])
                if self.empty:
                    self.empty = self.nights.add(now, lefts['empty'])
        if self.status == 'live' and new['nomPerTeam'] != old['nomPerTeam'] and new['nomMode'] == old['nomMode'] == 'tokens':
            for t in self.teams:
                n = self.tok[t] - self.owe.get(t, 0) + new['nomPerTeam'] - old['nomPerTeam']
                self.tok[t], self.owe[t] = max(0, n), max(0, -n)
        if self.status == 'live' and new['nomMode'] != old['nomMode']:
            self.quiet, self.owe = 0, {}
            if new['nomMode'] == 'turns':
                self.next_turn(self.order[-1], now)
            else:
                self.turn = None
                for t in self.teams:        # "how many each team can have up": the ones up already count
                    self.tok[t] = max(0, new['nomPerTeam'] - sum(1 for l in self.lots if l.nom == t and not l.spent))
                for l in self.lots:
                    l.tok = None if l.spent else l.nom
        if self.status == 'live' and new['nomMode'] == 'turns' and new['nomSecs'] != old['nomSecs'] and self.turn:
            self.turn['ends'] = self.turn_ends(now)
            if self.paused:
                self.paused['turn'] = 0
        for q in self.queues.values():      # an opening bid the new rules don't take becomes the nearest lower one they do
            for it in q['items']:
                amt = min(it.get('amt') or 0, new['maxBid'] or 10 ** 9)
                it['amt'] = amt - amt % new['unit'] if amt - amt % new['unit'] > new['minBid'] else None

    def do_call(self, a, by, now):
        if self.status != 'setup':
            raise No('the calls are closed')
        c = self.calls.get(a['pid'])
        if not c or c['t'] != by['t'] or self.set['callsWho'] == 'cm' or (self.set['callsBy'] and now >= self.set['callsBy']):
            raise No('not its call')
        if a['y'] == -1:
            raise No('whether a prospect graduated is for the commissioner to say')
        self.do_cm_calls({'picks': [{'pid': a['pid'], 'y': a['y']}]}, by, now)

    def one_call(self, c, y, own):
        """(did it change anything?)"""
        if y and y > 0 and own is None and y not in dict(map(tuple, c['opts'])):
            raise No('no price for that')
        if y == -1 and c['kind'] != 'grad':
            raise No('not a prospect')
        if self.sale_of(c['id']) or self.lot_of(c['id']):
            raise No('sold, or up for bids')
        own = own if y and y > 0 else None          # (a salary only goes with years)
        price = lambda n, x: (x if x is not None else dict(map(tuple, c['opts'])).get(n)) if n and n > 0 else None
        if y == c.get('pick') and price(y, own) == price(c.get('pick'), c.get('own')):      # (the rules' own price typed by hand is the same call)
            return False
        if any(t != c['t'] and self.row(t, c['id']) for t in self.teams):
            raise No('traded away: the trade is taken back first')
        self.set_call(c, y, own)
        return True

    def do_cm_call(self, a, by, now):
        self.do_cm_calls({'picks': [a], 'force': a.get('force')}, by, now)

    def do_cm_calls(self, a, by, now):
        """all of them or none, and what counts is where they leave each team together"""
        if any(p['pid'] not in self.calls for p in a['picks']):
            raise No('no such call')
        was, maxes = json.dumps([self.teams, self.pool, self.calls]), dict(self.maxes)
        had = {t: (self.rooms(t), self.left(t)) for t in self.teams}
        try:
            if not sum([self.one_call(self.calls[p['pid']], p['y'], p.get('a')) for p in a['picks']]):
                raise No('nothing changed')
            for t in {self.calls[p['pid']]['t'] for p in a['picks']}:
                won = self.status != 'setup' or any(not x['off'] and x['by'] == t for x in self.sales)
                if won and not a.get('force') and (self.worse(t, had[t][0]) or self.left(t) < min(0, had[t][1])):
                    raise No('over its cap or roster')
        except No:
            self.teams, self.pool, self.calls = json.loads(was)
            self.maxes = maxes      # (a player kept takes the maxes on him along; the call was refused, so they stay)
            raise

    def do_cm_sync(self, a, by, now):
        """HQ's numbers as they are now; what the commissioner changed by hand stays on top of them, and so do the calls made"""
        if self.status != 'setup':
            raise No('the auction has started')
        was_all = self.keep()
        def books(t):       # what the calls made add to HQ's own numbers
            com, sp = [0] * 12, 0
            for c in self.calls.values():
                if c['t'] == t and c.get('pick') is not None:
                    cost, n = self.call_cost(c, c['pick'], c.get('own'))
                    com = [v + at(cost, k) - at(c['base']['c'], k) for k, v in enumerate(com)]
                    sp += c['base']['sp'] - n
            return com, sp
        before = {t: books(t) for t in self.teams}
        old = self.calls
        # the discounts the commissioner set by hand: they stay, whatever list HQ now has the player on
        hand = {i: p.get('htd') for i, p in list(old.items()) + list(self.pool.items()) if p.get('hand')}
        self.calls = {}
        for c in a.get('calls') or []:
            c = json.loads(json.dumps(c))
            c['base']['pool'] = any(p['id'] == c['id'] for p in a['pool'])
            if c['id'] in hand:
                c.update(htd=hand[c['id']], hand=1)
            w = old.get(c['id'])
            if w and w['t'] == c['t'] and w.get('pick') is not None:
                c['pick'], c['own'] = w['pick'], w.get('own')
            self.calls[c['id']] = c
        for h in a['teams']:
            x = self.teams[h['t']]
            hq, new = x['hq'], h['cap'] or {}
            (c0, s0), (c1, s1) = before[h['t']], books(h['t'])
            x['spots'] += h['spots'] - hq['spots'] + s1 - s0
            first = 0
            for k in range(12):
                d = at(new.get('com'), k) - at(hq['com'], k) + c1[k] - c0[k]
                e = at(new.get('adj'), k) - at(hq['adj'], k)
                put(x['cap']['com'], k, d)
                put(x['cap']['adj'], k, e)
                first = e - d if k == 0 else first
            if not self.caps_on(h['t']):
                x['budget'] += first
            if new.get('sheet') is not None and x.get('cap'):
                x['cap']['sheet'] = json.loads(json.dumps(new['sheet']))
            x['hq'] = {'com': list(new.get('com') or []), 'adj': list(new.get('adj') or []), 'spots': h['spots']}
        if a.get('caps') and self.set['caps']:
            self.set = dict(self.set, caps=a['caps'])
        was, self.pool = self.pool, {}
        for p in a['pool']:
            self.pool[p['id']] = dict(p, **({'htd': hand[p['id']], 'hand': 1} if p['id'] in hand else {}))   # (as HQ has him now; taken out by hand: below)
        for i, p in was.items():
            if i not in self.pool and (p.get('added') or self.sale_of(i)):
                self.pool[i] = p
        for c in self.calls.values():
            self.in_pool(c)
        if any(self.sale_of(i) and i not in old for i in self.calls) or any(not x['off'] and x['pid'] not in self.pool for x in self.sales):
            self.back_to(was_all)
            raise No('sold here, and HQ now has a contract call on him: the sale is given back first')
        for c in self.calls.values():       # the calls made stay on the new cap sheets
            if c.get('pick') is not None:
                self.set_call(c, c['pick'], c.get('own'))
        for i, p in was.items():            # and whoever was taken out stays out, one with a contract call to make too
            if p.get('out') and i in self.pool:
                self.pool[i]['out'] = 1

    # ---- trades between two teams
    def row(self, t, pid):
        """his contract on t's cap sheet"""
        return next((r for r in (self.teams[t].get('cap') or {}).get('sheet') or [] if r.get('id') == pid), None)

    def seasons(self, ts):
        """how many seasons cap space can move for between these teams"""
        return len(self.set['caps']) if all(self.caps_on(t) for t in ts) else 1

    def hand_over(self, pid, t, to, sale=None):
        """one player from t to the other team: with his sale, or with his row on the cap sheet"""
        if sale:
            s = self.sale(sale[0])
            s['to'] = to if to != s['by'] else None
            return
        r = self.row(t, pid)
        self.teams[t]['cap']['sheet'].remove(r)
        self.teams[to]['cap']['sheet'].append(r)
        c = r.get('c') or []
        spot = 1 if len(c) and c[0] is not None and r.get('ct') != 'MNR' else 0
        for x, way in ((self.teams[t], -1), (self.teams[to], 1)):
            if not self.caps_on(x['t']):
                x['budget'] -= way * at(c, 0)
            for k in range(len(c)):
                put(x['cap']['com'], k, way * at(c, k))
            x['spots'] -= way * spot

    def cap_over(self, t, to, amounts):
        for k, d in enumerate(amounts):
            for x, way in ((self.teams[t], -1), (self.teams[to], 1)):
                if x.get('cap'):
                    put(x['cap']['adj'], k, way * d)
                if k == 0 and not self.caps_on(x['t']):
                    x['budget'] += way * d

    def deal(self, ts, moves, caps, force):
        """all of it at once; refused when it leaves one of the two with less than nothing, and less than before"""
        was, tos = json.dumps(self.teams), [(s, s.get('to')) for s in self.sales]
        had = {t: self.rooms(t) + [self.left(t)] for t in ts}
        for m in moves:
            self.hand_over(*m)
        for (t, to), c in zip((ts, ts[::-1]), caps):
            self.cap_over(t, to, c)
        if not force and any(x < min(0, y) for t in ts for x, y in zip(self.rooms(t) + [self.left(t)], had[t])):
            self.teams = json.loads(was)
            for s, to in tos:
                s['to'] = to
            raise No('one of them would have less than nothing')

    def do_cm_trade(self, a, by, now):
        if self.status == 'setup':
            raise No('not opened yet')
        two = a.get('sides') or []
        ts = [x.get('t') for x in two]
        if len(a.get('note') or '') > 120:
            raise No('a note over 120 characters')
        if len(two) != 2 or ts[0] == ts[1] or any(t not in self.teams for t in ts):
            raise No('two different teams')
        moves, caps, n = [], [], self.seasons(ts)
        for x, to in zip(two, ts[::-1]):
            pids, cap = [str(p) for p in x.get('pids') or []], x.get('cap') or []
            if len(pids) > 30:
                raise No('over 30 players')
            for p in pids:
                s = self.sale_of(p)
                if p in [m[0] for m in moves]:
                    raise No('in it twice')
                if self.lot_of(p):
                    raise No('up for bids')
                if s and holder(s) == x['t']:
                    moves.append((p, x['t'], to, (s['id'], s['at'])))      # (that sale: one corrected or reopened since is another)
                elif not s and self.row(x['t'], p):
                    if (self.teams[to].get('cap') or {}).get('sheet') is None:
                        raise No('no cap sheet to put his row on')
                    moves.append((p, x['t'], to, None))
                else:
                    raise No('not its player')
            if any(not isinstance(v or 0, int) or (v or 0) < 0 for v in cap):
                raise No('not an amount')
            if any(cap[n:]):
                raise No('no cap for that season')
            caps.append([v or 0 for v in cap[:n]])
        if not moves and not any(map(any, caps)):
            raise No('nothing moves')
        self.deal(ts, moves, caps, a.get('force'))
        self.trades.append({'id': 'T%d' % (len(self.trades) + 1), 't': ts, 'moves': moves, 'cap': caps, 'on': True})

    def take_back(self, id, force):
        k = next((i for i, x in enumerate(self.trades) if x['id'] == id and x['on']), None)
        if k is None:
            raise No('no such trade')
        x = self.trades[k]
        for p, t, to, sale in x['moves']:
            if any(y['on'] and p in [m[0] for m in y['moves']] for y in self.trades[k + 1:]):
                raise No('in a later trade: that one is taken back first')
            if not any((s['id'], s['at']) == sale and not s['off'] and holder(s) == to for s in self.sales) if sale else not self.row(to, p):
                raise No('the team doesn\'t have him any more')
        self.deal(x['t'], [(p, to, t, sale) for p, t, to, sale in x['moves']], [x['cap'][1], x['cap'][0]], force)
        x['on'] = False

    # ---- what the room shows
    def keep(self):
        return copy.deepcopy({k: v for k, v in self.__dict__.items() if k != 'nights'})

    def back_to(self, was):
        self.__dict__.update(was)

    def answers(self):
        o = {'status': self.status, 'paused': 1 if self.paused else 0, 'turn': self.turn and self.turn['t']}
        o['order'] = ' '.join(self.order)
        o['last players'] = self.closing and self.closing['end']
        o['last players at'] = self.closes and [self.closes['at'], self.closes['end']]
        o['tok'] = dict(self.tok)
        for l in self.lots:
            o[l.id] = {'player': l.pid, 'bid': l.bid, 'leads': l.by, 'next bid': self.next(l.bid)}
            if not self.paused:
                o[l.id]['ends'] = l.ends
        if self.turn and self.turn['ends'] and not self.paused:
            o['turn ends'] = self.turn['ends']
        for t in self.teams:
            o[t] = {'budget': self.budget(t), 'spots': self.teams[t]['spots'], 'money left': self.money(t), 'spots left': self.left(t), 'can bid up to': self.most(t)}
            if self.caps_on(t):
                o[t]['later seasons'] = [self.room(t, k) for k in range(len(self.set['caps']))]
            same = {}           # (it's one number for every player he isn't leading and gets no discount on)
            for l in self.lots:
                k = (l.id if l.by == t else None, self.pool[l.pid].get('htd') == t)
                if k not in same:
                    same[k] = self.most(t, l.pid, l if l.by == t else None)
                o[t]['on ' + l.id] = same[k]
        for s in self.sales:
            if not s['off']:
                o['sale ' + s['id']] = {'player': s['pid'], 'to': s['by'], 'bid': s['bid'], 'pays': s['pay'], 'years': s['term'], 'at': s['at'], 'with': holder(s)}
        return o


def holder(s):
    """the team that has a sold player now: the one that won him, until he's traded"""
    return s.get('to') or s['by']


def put(xs, k, d):
    """adds d at place k of a list that may still be shorter"""
    if d:
        while len(xs) <= k:
            xs.append(0)
        xs[k] += d


def at(xs, k):
    return (xs[k] or 0) if xs and k < len(xs) else 0


# ---------------------------------------------------------------------------------------------------------- what the room said
def room_answers(s):
    """the room's answers (auction_trace.js) in the same words"""
    o = {'status': s['status'], 'paused': s['paused'], 'turn': s['turn'] and s['turn']['t'], 'order': ' '.join(s['order']), 'last players': s.get('last'), 'last players at': s.get('lastAt')}
    o['tok'] = s['tok']
    for l in s['lots']:
        o[l['id']] = {'player': l['pid'], 'bid': l['bid'], 'leads': l['by'], 'next bid': l['next']}
        if not s['paused']:
            o[l['id']]['ends'] = l['ends']
    if s['turn'] and s['turn']['ends'] and not s['paused']:
        o['turn ends'] = s['turn']['ends']
    for x in s['teams']:
        o[x['t']] = {'budget': x['budget'], 'spots': x['spots'], 'money left': x['money'], 'spots left': x['left'], 'can bid up to': max(0, x['most'])}
        if x.get('rooms'):
            o[x['t']]['later seasons'] = x['rooms']
        for l, m in zip(s['lots'], x['on']):
            o[x['t']]['on ' + l['id']] = max(0, m)
    for d in s['done']:
        if not d['off']:
            o['sale ' + d['id']] = {'player': d['pid'], 'to': d['by'], 'bid': d['bid'], 'pays': d['pay'], 'years': d['term'], 'at': d['at'], 'with': d.get('now') or d['by']}
    return o


def differences(mine, room):
    out = []
    for k in list(mine) + [k for k in room if k not in mine]:
        a, b = mine.get(k), room.get(k)
        if a == b:
            continue
        if isinstance(a, dict) and isinstance(b, dict):
            out += ['%s %s: referee %s, room %s' % (k, q, a.get(q), b.get(q)) for q in list(a) + [q for q in b if q not in a] if a.get(q) != b.get(q)]
        else:
            out.append('%s: referee %s, room %s' % (k, a, b))
    return out


def csv_rows(text):
    return list(csv.reader(io.StringIO(text.lstrip('\ufeff'))))


def results(R, text, names=None):
    """the results export, row by row, against the sales as the referee has them"""
    rows = csv_rows(text)
    head = {h: i for i, h in enumerate(rows[0])}
    first = int(str(R.set['firstSeason'])[:4])
    year = lambda k: '%d-%02d' % (first + k, (first + k + 1) % 100)
    money = lambda x: '%.2f' % (x / 100)
    team = lambda t: R.teams[t].get('name') or t if t else ''
    want = sorted((s for s in R.sales if not s['off']), key=lambda s: s['at'])
    got = [r for r in rows[1:] if len(r) > 1 and r[0].isdigit()]
    out = [] if len(got) == len(want) else ['the results export has %d sales, the referee %d' % (len(got), len(want))]
    left = list(got)
    for s in want:
        row = {'Fantasy team': team(s['by']), 'Winning bid ($M)': money(s['bid']), 'Hometown discount': 'yes' if s['pay'] != s['bid'] else '',
               'Traded to': team(s.get('to')), 'Pays ($M)': money(s['pay']), 'Years': str(s['term']), 'First season': year(0), 'Last season': year(s['term'] - 1),
               'Sold at (UTC)': dt.datetime.fromtimestamp(s['at'] / 1000, dt.timezone.utc).strftime('%Y-%m-%d %H:%M')}
        name = (names or {}).get(s['pid']) or R.pool.get(s['pid'], {}).get('n')
        mine = next((r for r in left if r[head['Player']].lstrip("'") == name), None)
        if not mine:
            out.append('%s: not in the results export' % name)
            continue
        left.remove(mine)
        out += ['%s, %s: referee %s, the results export %s' % (name, k, v, mine[head[k]]) for k, v in row.items() if mine[head[k]].lstrip("'") != v]
    return out


def sheets(R, S, say):
    """whose cap sheet each contract is on at the end, and the trades that count"""
    out = []
    for x in S['teams']:
        rows = lambda cap: sorted((say.who(r['id']), [say.m(v) for v in r['c']]) for r in (cap or {}).get('sheet') or [] if r.get('id'))
        a, b = rows(R.teams[x['t']].get('cap')), rows(x.get('cap'))
        out += ['%s\'s cap sheet has %s here, not in the room' % (say.team[x['t']], r) for r in a if r not in b] + ['%s\'s cap sheet has %s in the room, not here' % (say.team[x['t']], r) for r in b if r not in a]
    a, b = [x['id'] for x in R.trades if x['on']], [x['id'] for x in S.get('trades') or [] if not x.get('u')]
    return out + ([] if a == b else ['the trades that count: referee %s, room %s' % (a, b)])


def referee_trace(path):
    """an auction written down move by move: every answer after every move"""
    lines = [json.loads(x) for x in open(path, encoding='utf-8')]
    R, last, bad = Referee(lines[0]['base']), None, []
    for i, x in enumerate(lines[1:-1], 1):
        r = x['r']
        ok, why = R.move(r)
        last = x.get('s', last)
        d = []
        if ok != bool(x['ok']) and r['a']['type'] not in ('chat', 'cm.entered'):       # (ticking off a contract decides nothing)
            d.append('the move: referee %s, room %s' % ('counts it' if ok else 'refuses it (' + why + ')', 'counts it' if x['ok'] else 'refuses it (' + x.get('err', '') + ')'))
        room = room_answers(last)
        R.agree_turn(room['turn'], r['at'])
        d += differences(R.answers(), room)
        if d:
            return i - 1, len(lines) - 2, ['move %d, %s' % (i, 'the clock' if r.get('tick') else json.dumps(r['by']) + ' ' + json.dumps(r['a'])[:300])] + d
    return len(lines) - 2, len(lines) - 2, bad + results(R, lines[-1]['results']) + sheets(R, lines[-1]['end'], Say(lines[-1]['end']))


# ---------------------------------------------------------------------------------------------- the real auction, afterwards
class Say:
    """names and times for people: everybody knows the league's own clock"""

    def __init__(self, S):
        self.team = {t['t']: t.get('name') or t['t'] for t in S['teams']}
        self.name = {i: p.get('n') for i, p in S['pool'].items()}
        self.name.update({c['id']: c['n'] for c in S.get('calls') or [] if c.get('n')})
        self.tz = ZoneInfo((S['settings'].get('sleep') or {}).get('tz') or 'America/New_York')

    def who(self, pid):
        return self.name.get(pid) or pid

    def when(self, ms):
        return dt.datetime.fromtimestamp(ms / 1000, self.tz).strftime('%b %d, %I:%M:%S %p').replace(' 0', ' ')

    def m(self, x):
        if x is None:
            return 'nothing'
        t = '%.2f' % (abs(x) / 100)
        return ('-' if x < 0 else '') + '$' + (t[:-1] if t[-1] == '0' else t) + 'M'


def told(log):
    """the bids as the room's history has them: (player up, moment) -> (price, who leads) after everything that happened to him then; and the ones before
    the last of each moment"""
    out, way = {}, []
    for e in log:
        if e['k'] in ('open', 'bid', 'cm', 'auto', 'undo', 'reopen'):
            k = (e['l'], e['at'])
            way += [(k, out[k])] if k in out else []
            out[k] = (e['a'], e.get('t'))
    return out, way


def referee_folder(d):
    """the server's folder: every move as it came in, played again; the history and the position the room was left with"""
    J = lambda f: json.load(open(os.path.join(d, f), encoding='utf-8'))
    L = lambda f: [json.loads(x) for x in open(os.path.join(d, f), encoding='utf-8') if x.strip()] if os.path.exists(os.path.join(d, f)) else []
    base, S, recs = J('base.json'), J('state.json'), L('records.jsonl')
    R, say, out, mine = Referee(base), Say(S), [], {}
    refused = sorted(L('refused.jsonl'), key=lambda r: r['at'])
    moments = {r['at'] for r in recs if not r.get('tick')}       # (one in the same millisecond as a move that counted: which came first isn't written down)
    refused = [r for r in refused if recs and r['at'] > recs[0]['at'] and r['at'] not in moments and r['a'].get('type') in ('bid', 'max', 'nominate', 'cm.max') and 'start' not in r['a']]
    way = {}
    turned, turns = 0, {e['at']: e['t'] for e in S['log'] if e['k'] == 'turn'}
    said = {}
    for e in S['log']:
        said.setdefault(e['at'], set()).add(e['k'])

    def look(at):
        for l in R.lots + [x['lot'] for x in R.sales if x.get('lot') and not x['off']]:       # (one can get a bid and be sold in the same moment)
            if last.get(l.id) != (l.bid, l.by):
                last[l.id] = mine[(l.id, at)] = (l.bid, l.by)
    last = {l.id: (l.bid, l.by) for l in R.lots}
    first = dict(last)          # (a base from the middle of an auction: where its players stood)
    for i, r in enumerate(recs):
        while refused and refused[0]['at'] < r['at']:       # a move the room refused must be one the rules refuse
            q, keep = refused.pop(0), R.keep()
            ok, _ = R.apply(q)
            R.back_to(keep)
            turned += 1
            if ok:
                out.append('%s, %s: the room refused %s of %s (%s); the referee would have counted it' % (
                    say.when(q['at']), say.team.get((q.get('by') or {}).get('t'), '?'), q['a']['type'], say.m(q['a'].get('amt')), q.get('err')))
        # a turn was given and none was let go by, so nobody was on the clock until then: no team could nominate for a while (a change of the
        # commissioner's during a pause, say). The room takes the turn back at once and the history has no line for that
        k = said.get(r['at'], ())
        if r.get('tick') and 'turn' in k and not {'miss', 'pass', 'open'} & set(k) and R.turn and R.turn['ends'] and R.turn['ends'] <= r['at']:
            R.turn = None
        try:
            ok, why = R.move(r)
        except Exception as e:          # noqa: BLE001 (a file with something the referee doesn't know is a finding too)
            return ['%s: the referee stopped at move %d (%s: %s)' % (say.when(r['at']), i + 1, type(e).__name__, e)], ''
        if not ok and r['a']['type'] not in ('chat', 'cm.entered'):
            out.append('%s: the room counted %s; the referee refuses it (%s)' % (say.when(r['at']), json.dumps(r['a'])[:160], why))
            break
        if r['at'] in turns:
            R.agree_turn(turns[r['at']], r['at'])
        look(r['at'])
        for i_, bids in R.way.items():
            way.setdefault((i_, r['at']), set()).update(bids)
        R.way = {}
    room, passed = told([e for e in S['log'] if recs and e['at'] >= recs[0]['at']])
    lots = {e['l']: e['p'] for e in S['log'] if e.get('l') and e.get('p')}
    for k in sorted(set(room) | set(mine), key=lambda k: (k[1], k[0])):
        a, b = mine.get(k), room.get(k)
        if a is None and b == next((mine[j] for j in sorted((j for j in mine if j[0] == k[0] and j[1] < k[1]), key=lambda j: -j[1])), first.get(k[0])):
            continue            # (said again with nothing changed: an undo and the same max bidding again)
        if a != b:
            out.append('%s, %s: referee %s, the room\'s history %s' % (say.when(k[1]), say.who(lots.get(k[0])), a and '%s by %s' % (say.m(a[0]), say.team.get(a[1], a[1])), b and '%s by %s' % (say.m(b[0]), say.team.get(b[1], b[1]))))
    out += ['%s, %s: the room\'s history has %s by %s on the way; no bid or max of that team went to that' % (say.when(k[1]), say.who(lots.get(k[0])), say.m(x[0]), say.team.get(x[1], x[1]))
            for k, x in passed if x not in way.get(k, ())]
    out += the_end(R, S, say)
    n = sum(1 for r in recs if not r.get('tick'))
    return out, '%d moves, %d refused ones, %d sales, every price, leader, clock, contract and budget' % (n, turned, sum(1 for s in R.sales if not s['off']))


def the_end(R, S, say):
    """the position the room was left with"""
    out = []
    eq = lambda what, a, b: a == b or out.append('%s: referee %s, room %s' % (what, a, b))
    eq('the auction is', R.status, S['status'])
    eq('paused', bool(R.paused), bool(S.get('paused')))
    eq('the last players called (1: it ends with them)', R.closing and R.closing['end'], S.get('last') and S['last']['end'])
    eq('the last players at', R.closes and (say.when(R.closes['at']), R.closes['end']), S.get('lastAt') and (say.when(S['lastAt']['at']), S['lastAt']['end']))
    turn = S['turn'] and S['order'][S['turn']['i']]
    R.agree_turn(turn, S['log'][-1]['at'])
    eq('whose turn', R.turn and R.turn['t'], turn)
    eq('players up', {say.who(l.pid): (say.m(l.bid), say.team.get(l.by)) + (() if R.paused else (say.when(l.ends),)) for l in R.lots},
       {say.who(l['pid']): (say.m(l['bid']), say.team.get(l['by'])) + (() if S.get('paused') else (say.when(l['ends']),)) for l in S['lots']})
    a = {s['id']: s for s in R.sales if not s['off']}
    b = {s['id']: s for s in S['done'] if not s.get('ret') and not s.get('void')}
    f = lambda pid, by, bid, pay, term, at: '%s for %s (pays %s, %d year%s) at %s' % (say.team.get(by, by), say.m(bid), say.m(pay), term, 's' if term != 1 else '', say.when(at))
    for i in sorted(set(a) | set(b), key=lambda i: int(i[1:])):
        eq(say.who((a.get(i) or b.get(i))['pid']), i in a and f(*[a[i][k] for k in ('pid', 'by', 'bid', 'pay', 'term', 'at')]), i in b and f(*[b[i][k] for k in ('pid', 'by', 'bid', 'pay', 'term', 'soldAt')]))
    for x in S['teams']:
        eq(say.team[x['t']] + ', cap space for the auction and open spots', (say.m(R.budget(x['t'])), R.teams[x['t']]['spots']), (say.m(x['budget']), x['spots']))
        eq(say.team[x['t']] + ', nominations left', R.tok[x['t']], S['tok'][x['t']])
    for i in sorted(set(a) & set(b), key=lambda i: int(i[1:])):
        eq(say.who(a[i]['pid']) + ' is with', say.team.get(holder(a[i])), say.team.get(holder(b[i])))
    return out + sheets(R, S, say)


def referee_file(path):
    """one backup or download: no private maxes and no team changes in it to play again, so its history is checked line by line: every
    bid a legal step over the last, every player sold to the last bidder standing, for its price, at the end of his clock, for the
    years and pay the rules say. What a line can't prove (a clock the commissioner set by hand) is left out and counted."""
    S = json.load(open(path, encoding='utf-8'))
    short = isinstance(S, dict) and 'view' in S     # "Keep this auction": the record in raw/auctions/, without the lines on contract calls, the pool and the last players' time
    if short:
        S = dict(S['view'], pool=S['pool'], log=S['log'])
    if not isinstance(S, dict) or not all(k in S for k in ('settings', 'teams', 'log', 'done', 'pool')):
        sys.exit('%s isn\'t a backup, a download or a record of an auction' % path)
    say, log, out = Say(S), sorted(S['log'], key=lambda e: e['s']), []
    rules = dict(S['settings'])
    for e in reversed(log):                 # the rules as they were at the start; each change comes back at its own moment
        for k, was, _ in reversed(e.get('ch') or []):
            rules[k] = was
    R = Referee(dict(S, settings=rules, lots=[], done=[], trades=[], maxes={}, status='live', turn=None, tok={t['t']: 0 for t in S['teams']}))
    lots, sold, n, sure = {}, {}, {'bids': 0, 'sales': 0, 'clocks': 0}, True
    paused = closing = closes = None
    trades, counts, has, kept = {x['id']: x for x in S.get('trades') or []}, set(), {}, {}      # has: sale -> the team a trade took him to; kept: contract -> the same
    known = set(R.pool)
    for c in S.get('calls') or []:          # (let go, sold, given back and then kept after all: not in the pool any more)
        R.pool.setdefault(c['id'], {'id': c['id'], 'n': c.get('n'), 'htd': c.get('htd')})
    byhand = {e.get('p') for e in log if e['k'] == 'pool' or e.get('p') not in known or R.pool[e['p']].get('hh')}      # (his hometown team was set by hand at some point, or HQ's
    # newer rosters took him out: the file has the last pool only)
    bad = lambda e, why: out.append('%s, %s: %s' % (say.when(e['at']), say.who(e.get('p')), why))
    for i, e in enumerate(log):
        k, at_, l = e['k'], e['at'], lots.get(e.get('l'))
        if k == 'set':
            R.set = dict(R.set, **{x[0]: x[2] for x in e.get('ch') or []})
            if any(x[0] == 'sleep' for x in e.get('ch') or []) or not e.get('ch'):
                R.nights = Nights(R.set['sleep'])
                for x in lots.values():
                    x.sure = False
        elif k == 'pause':
            paused = at_
            for x in lots.values():
                x.left = R.nights.between(at_, x.ends)
                x.sure = x.sure and at_ <= x.ends and e.get('cm')     # (one by the server itself, after an outage, is written down later than it counts from)
        elif k == 'resume':
            paused = None
            for x in lots.values():
                x.ends, x.sure = R.nights.add(at_, x.left), None if x.sure else x.sure     # (None: at least this long; a resume can leave more)
        elif k == 'open':
            l = lots[e['l']] = Lot(e['l'], e['p'], e['t'], e['t'], e['a'], R.nights.add(at_, R.set['openSecs'] * 1000))
            if closing and not e.get('cm'):
                bad(e, 'put up by %s after the commissioner called the last players' % say.team.get(e['t']))
            elif closes and at_ >= closes and not e.get('cm'):
                bad(e, 'put up by %s after the time set for the last players (%s)' % (say.team.get(e['t']), say.when(closes)))
            l.sure, l.left, l.moved = not paused, 0, None      # (a max that was waiting for him bids at once: that counts as a new high bid)
            if e['a'] < R.set['minBid']:
                bad(e, 'put up at %s, under the minimum bid' % say.m(e['a']))
        elif k in ('bid', 'cm', 'auto') and l:
            n['bids'] += 1
            if k != 'auto' and (e['a'] < R.next(l.bid) or e['t'] == l.by):
                bad(e, '%s bid %s on %s by %s: the next bid was %s' % (say.team.get(e['t']), say.m(e['a']), say.m(l.bid), say.team.get(l.by), say.m(R.next(l.bid))))
            if k == 'auto' and e['a'] < l.bid:
                bad(e, 'a max bid %s, under the price %s' % (say.m(e['a']), say.m(l.bid)))
            mv = (at_, e.get('g'))
            if l.moved == mv and k == 'auto' and e.get('g') is None and R.set['extMode'] == 'add':
                l.sure = False          # (two moves in the same instant would add time twice, and a download doesn't say)
            if l.moved != mv or k != 'auto':       # (one move adds time once, however many maxes answer it)
                if at_ > l.ends and l.sure and not (k == 'auto' and R.set['sleep']['on'] and not R.set['sleepBids']):     # (a max that answers in the morning can be late, and a resume can leave more than he had)
                    bad(e, 'a bid after his clock had run out (%s)' % say.when(l.ends))
                R.extend(l, at_)
            l.bid, l.by, l.moved = e['a'], e['t'], mv
        elif k == 'undo' and l:
            l.bid, l.by, l.sure = e['a'], e['t'], False
        elif k == 'clock' and l:
            l.sure = False
        elif k == 'last':
            if e.get('auto') and not short and (not closes or at_ < closes):
                bad(e, 'the last players were called by themselves, and the time set for it %s' % ('was ' + say.when(closes) if closes else 'was none'))
            closing, closes = not e.get('off'), None
        elif k == 'lastat' and e.get('soon'):       # (a reminder sets nothing: it says the time that was set)
            if e['to'] != closes:
                bad(e, 'a reminder of the last players at %s, and the time set was %s' % (say.when(e['to']), say.when(closes) if closes else 'none'))
        elif k == 'lastat':
            closes = None if e.get('off') else e['to']
        elif k == 'end':
            closes = None
            if lots:
                bad(e, 'over with %d still up' % len(lots))
        elif k in ('trade', 'untrade'):
            x, back = trades.get(e.get('tr')), k == 'untrade'
            if not x or back != (x['id'] in counts):
                bad(e, 'trade %s was %s' % (e.get('tr'), 'taken back and didn\'t count' if back else 'entered twice, or isn\'t in the file'))
                continue
            (counts.discard if back else counts.add)(x['id'])
            one, two = x['t']
            if not any(y['k'] == 'start' for y in log[:i]):
                bad(e, 'a trade before the auction had opened')
            if sorted(e.get('ps') or []) != sorted(m['p'] for ms in x['mv'] for m in ms):
                bad(e, 'trade %s: the history and the trade don\'t have the same players' % x['id'])
            for t, to, m in [(one, two, m) for m in x['mv'][0]] + [(two, one, m) for m in x['mv'][1]]:
                t, to = (to, t) if back else (t, to)
                y = next((y for y in sold.values() if y['p'] == m['p']), None)
                if (has.get(y['l'], y['t']) if y else None if m.get('w') else kept.get(m['p'], t)) != t:
                    bad(dict(e, p=m['p']), 'traded by %s, which didn\'t have him' % say.team.get(t))
                elif y and m['a'] != y['pay']:
                    bad(dict(e, p=m['p']), 'traded at %s, sold for %s' % (say.m(m['a']), say.m(y['pay'])))
                if y:
                    has[y['l']] = to
                else:
                    kept[m['p']] = to
        elif k in ('void', 'unsold'):
            if k == 'unsold' and has.get(e['l'], e['t']) != e['t']:
                bad(e, 'the sale was given back while %s had him from a trade' % say.team.get(has[e['l']]))
            lots.pop(e['l'], None)
            sold.pop(e['l'], None)
        elif k == 'reopen':
            if has.get(e['l'], e['t']) != e['t']:
                bad(e, 'the sale was reopened while %s had him from a trade' % say.team.get(has[e['l']]))
            sold.pop(e['l'], None)
            l = lots[e['l']] = Lot(e['l'], e['p'], None, e['t'], e['a'], 0)
            l.sure, l.left, l.moved = False, 0, (at_, e.get('g'))
        elif k == 'call':
            if kept.pop(e['p'], e.get('t')) != e.get('t'):
                bad(e, 'his contract call was changed while another team had him from a trade')
        elif k == 'sold':
            sold[e['l']] = e
            has.pop(e['l'], None)       # (a sale reopened keeps its number)
            n['sales'] += 1
            who, price = e['t'], e['a']
            # (sold by hand before the start, his team's call on his contract still open: his hometown team is written down when the call is made, and
            # the record keeps the last pool only)
            early = (R.pool.get(e['p']) or {}).get('from') and not any(y['k'] == 'start' for y in log[:i])
            pay = sorted({price, R.less(price)}) if e['p'] in byhand or early else [R.pay(who, e['p'], price)]
            if R.years(price) != e['term']:
                bad(e, 'sold for %s: %d years by the rules, the room says %d' % (say.m(price), R.years(price), e['term']))
            if e['pay'] not in pay:
                bad(e, '%s pays %s for a bid of %s: by the rules %s' % (say.team.get(who), say.m(e['pay']), say.m(price), say.m(pay[0])))
            if l and not e.get('cm'):
                if (l.bid, l.by) != (price, who):
                    bad(e, 'sold to %s for %s, but the last bid standing was %s by %s' % (say.team.get(who), say.m(price), say.m(l.bid), say.team.get(l.by)))
                if l.sure is not False:
                    n['clocks'] += 1
                    if (at_ != l.ends) if l.sure else (at_ < l.ends):
                        bad(e, 'sold at %s: his clock ran out at %s' % (say.when(at_), say.when(l.ends)))
            lots.pop(e['l'], None)
    end = {d['id']: d for d in S['done'] if not d.get('ret') and not d.get('void')}
    for i in sorted(set(end) | set(sold), key=lambda i: int(i[1:])):
        a, b = sold.get(i), end.get(i)
        if not a or not b or (a['t'], a['a'], a['pay'], a['term']) != (b['by'], b['bid'], b['pay'], b['term']):
            out.append('%s: the history and the list of sales don\'t agree' % say.who((a or b).get('p') or b.get('pid')))
        elif has.get(i, a['t']) != holder(b):
            out.append('%s: by the trades in the history he is with %s, by the list of sales with %s' % (say.who(a['p']), say.team.get(has.get(i, a['t'])), say.team.get(holder(b))))
    calls = {c['id'] for c in S.get('calls') or []} if short else ()
    for p, t in kept.items():
        if p not in calls and not any(r.get('id') == p for x in S['teams'] if x['t'] == t for r in (x.get('cap') or {}).get('sheet') or []):
            out.append('%s: by the trades in the history he is with %s, but not on its cap sheet' % (say.who(p), say.team.get(t)))
    if counts != {x['id'] for x in trades.values() if not x.get('u')}:
        out.append('the history and the list of trades don\'t agree on which ones count')
    over = []
    R.sales = [{'id': d['id'], 'pid': d['pid'], 'by': d['by'], 'bid': d['bid'], 'pay': d['pay'], 'term': d['term'], 'at': d['soldAt'], 'off': False, 'to': d.get('to')} for d in end.values()]
    R.set = S['settings']
    for t in R.teams:
        if R.money(t) < 0 or R.left(t) < 0:
            over.append('%s ends %s, %d spots left' % (say.team[t], say.m(R.money(t)), R.left(t)))
    return out, '%d bids and %d sales in its history (%d of the closing times could be worked out)%s' % (n['bids'], n['sales'], n['clocks'], ''.join('; note: ' + x for x in over))


def referee(path):
    """(what doesn't agree, what was compared)"""
    if not os.path.exists(path):
        sys.exit('there is no ' + path)
    if os.path.isdir(path):
        if not all(os.path.exists(os.path.join(path, f)) for f in ('base.json', 'records.jsonl', 'state.json')):
            sys.exit('%s isn\'t the auction server\'s data folder (it has base.json, records.jsonl and state.json)' % path)
        return referee_folder(path)
    if path.endswith('.json'):
        return referee_file(path)
    n, m, bad = referee_trace(path)
    return bad, '%d of %d moves' % (n, m)


if __name__ == '__main__':
    args, every = [a for a in sys.argv[1:] if a != '-v'], '-v' in sys.argv
    if not args:
        sys.exit(__doc__)
    fails = 0
    for f in args:
        bad, what = referee(f)
        name = os.path.basename(os.path.normpath(f))
        if bad:
            fails += 1
            print('❌ %s: %d thing%s the referee sees differently' % (name, len(bad), '' if len(bad) == 1 else 's'))
            print('\n'.join('    ' + b for b in (bad if every else bad[:12])))
        else:
            print('✅ %s: the referee agrees with the room (%s)' % (name, what))
    if len(args) > 1:
        print('%d auctions, %d with a difference' % (len(args), fails))
    sys.exit(1 if fails else 0)
