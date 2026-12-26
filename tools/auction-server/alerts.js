'use strict';
/* Alerts with the auction room closed: what a team needs to know in a slow auction (days of 24-hour clocks), sent to
   its phones and computers (Web Push: the browser's own notifications, no app to install) and, for a manager who
   wants it, by email.

   What is sent (each team picks which, on the room's 🔔 Alerts):
     bids   outbid on a player it led (its max bid topped included); a player it had a max on put up, and whether
            that max leads
     want   a player on its ★ list put up by another team
     soon   about an hour left on a player on its ★ list, or one it was outbid on, that it doesn't lead. Once for each
            player, and again only after a bid took his clock back over the hour; none with clocks under two hours
     won    a player it won, the price, the years (and what it pays with a hometown discount)
     turn   its turn to nominate (turns), a nomination back (tokens), a player its nomination queue put up for it
     nag    only in an auction set to have it (settings.remind, off): the commissioner's reminder that it has a nomination it
            hasn't used, by a button on the Commissioner page, at most one every 12 hours. Never by itself
     calls  before the auction: contract calls it hasn't made, a day before they close
     home   a player it has the hometown discount on put up by another team
     room   the auction starts, pauses (and why), runs again, ends; the last players (called, or the time set for them,
            moved, taken back, and once more about 15 minutes before)
   One player (tell: {pid: {up, out, hour}}, the bell "Tell me about him"): put up, outbid on him, about an hour left. What is chosen there goes before
   the list above, both ways, for that player only: the same alerts by the same rules, never one more. He is on the ★ list with it.

   Web Push: the page subscribes with the browser's push service (Chrome and Android: Google; Firefox: Mozilla; Safari
   and iPhone home-screen apps: Apple) and the server sends each message encrypted for that device only (RFC 8291,
   signed with the server's own key, RFC 8292: tools/app-server/webpush.js). A device's notifications belong to its
   sign-in: signed out (by itself, a new team password, the commissioner) and nothing more goes to it. A push service
   that says a subscription is gone has it forgotten.
   Email (the server needs a mail account: AUCTION_SMTP, see docs/AUCTION_ROOM.md): a manager adds an address, gets a
   six-digit code there, types it in the room. Alerts go in batches, at most one email per team every --mail-gap-ms
   (10 minutes), 40 a day; an outbid that's no longer true when the email goes (the team leads again) is left out, and
   one on a player sold since says who got him.
   Quiet hours (a team's own, off until it sets them): nothing goes out in them. When they end, one notification and one
   email with what still matters, a line for each player (a lead lost and won back is left out).
   Kept in alerts.json in the data folder (the server's push key, each team's devices and address): not part of the
   auction, so not in its records or backups.
   A server that stops between a bid and its alert (a power cut, an update): alerts-out.json has how far the auction's changes were
   looked at and the alerts still on their way. The next start sends those, and finds the changes nobody was told of in the
   records. What a push service had taken isn't sent again.

   The draft room (server.js --room draft) uses all of this with its own messages: o.kit, draft-alerts.js. Without it nothing here
   asks about a draft. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const WP = require(path.join(__dirname, '..', 'app-server', 'webpush.js'));
const MAIL = require(path.join(__dirname, '..', 'app-server', 'mail.js'));

const KINDS = { bids: 'You\'re outbid, or a player you set a max on is put up', want: 'Players on your ★ list put up', soon: 'About an hour left on a ★ player, or one you were outbid on, if you don\'t lead (only with clocks of two hours or more)', won: 'Players you win', turn: 'Your turn to nominate, a nomination back, or your queue putting a player up', nag: 'The commissioner\'s reminder that you have a nomination you haven\'t used', calls: 'Contract calls still to make, a day before they close', home: 'Your hometown-discount players put up', room: 'The auction starts, pauses, runs again or ends, and the time for the last players' };
const DEF = { bids: true, want: true, soon: true, won: true, turn: true, nag: true, calls: true, home: true, room: true };
const WEB_MAX = 8, MAIL_DAY = 40, CODE_MS = 864e5, WANT_MAX = 200, DUE_MS = 864e5, SOON_MS = 36e5, SLOW_SECS = 7200, NAG_FREE = 36e5, NAG_MS = 12 * 36e5;
const sha = (x) => crypto.createHash('sha256').update(String(x)).digest('hex');
const mask = (em) => { const [u, d] = String(em).split('@'); return u.slice(0, 1) + '•••@' + d; };

// in the draft room the commissioner has alerts of their own beside the teams' (no team code can be this)
const CM = '*';
function make(o) {
  const F = path.join(o.dir, 'alerts.json');
  // a copy in backups/, so that folder alone brings a lost machine's alerts back too (server.js keeps the sign-ins' copy there)
  const F2 = path.join(o.dir, 'backups', 'alerts-copy.json');
  // a file that can't be read is kept aside, never written over: it holds the push signing keys every device was made with
  let D = {}, noSave = false, lost = false;
  try { D = JSON.parse(fs.readFileSync(F, 'utf8')); } catch (e) {
    if (e.code === 'ENOENT') lost = true;
    else if (e instanceof SyntaxError) {
      const bad = F + '.bad-' + new Date().toISOString().replace(/[:.]/g, '-');
      try { fs.renameSync(F, bad); console.error('alerts.json could not be read (' + e.message + '): kept as ' + path.basename(bad)); lost = true; } catch (e2) { noSave = true; }
    } else { noSave = true; console.error('alerts.json could not be read (' + (e.code || e.message) + '): alerts run without saving until the server restarts'); }
  }
  // (a file with no team in it, made by a first start before a lost machine's backups were copied in, doesn't hide theirs: server.js, access.json)
  if (!lost && !noSave && D && !Object.keys(D.teams || {}).length) try { const x = JSON.parse(fs.readFileSync(F2, 'utf8')); if (Object.keys(x.teams || {}).length) lost = true; } catch (e) { /* no copy */ }
  if (lost) {
    try { D = JSON.parse(fs.readFileSync(F2, 'utf8')); console.log('alerts.json: devices, addresses and lists taken from backups/alerts-copy.json'); }
    catch (e) { D = {}; if (fs.existsSync(F2) || fs.readdirSync(o.dir).some((x) => /^alerts\.json\.bad-/.test(x))) console.error('No copy of the alerts either: starting over (managers turn alerts on again)'); }
  }
  if (!D || typeof D !== 'object') D = {};
  D.teams = D.teams || {};
  // never throws: a full or read-only disk must not take the auction down with it (the auction itself has its own care)
  const put = (f, x) => { const t = f + '.tmp', fd = fs.openSync(t, 'w', 0o600); try { fs.writeFileSync(fd, JSON.stringify(x || D)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); } (o.swap || fs.renameSync)(t, f); };
  const save = () => {
    if (noSave) return false;
    try { put(F); try { put(F2); } catch (e) { /* the copy only: the next save writes it again */ } return true; }
    catch (e) { console.error('alerts.json not saved (' + (e.code || e.message) + ')'); return false; }
  };
  // a server secret for the email codes' hashes (a 6-digit code hashed plainly is undone in a second)
  if (!D.secret) { D.secret = crypto.randomBytes(32).toString('hex'); save(); } else if (lost) save();
  const hm = (x) => crypto.createHmac('sha256', D.secret).update(String(x)).digest('hex');
  // what a mail or push server said, without an address in it (the commissioner sees it)
  const scrub = (x) => String(x || '').replace(/[^\s<>@"',;:]+@[^\s<>"',;:]+/g, '(address)').slice(0, 160);
  const webOn = !!o.subject, mailOn = !!(o.smtp && MAIL.okAddr(o.mailFrom));
  const GAP = Math.max(200, +o.gapMs || 6e5);
  const stat = { push: 0, pushFail: 0, gone: 0, mail: 0, mailFail: 0, err: '' };
  const team = (t) => { if (!D.teams[t]) D.teams[t] = {}; return D.teams[t]; };
  const kindsOf = (t) => Object.assign({}, K ? K.DEF : DEF, (D.teams[t] || {}).kinds || {});
  // does an alert go to a team: as the bell on that player says if it has one ("Tell me about him"), or else by the team's kinds
  const own = (x, k) => Object.prototype.hasOwnProperty.call(x || {}, k), tellOf = (t, pid) => { const y = (D.teams[t] || {}).tell; return pid && own(y, pid) ? y[pid] : null; };
  const ASKS = { want: (y) => y.up, home: (y) => y.up, max: (y) => y.up || y.out, out: (y) => y.out, soon: (y) => y.hour };
  const goes = (t, kind, it) => { const y = it && ASKS[it.form] && tellOf(t, it.pid); return y ? ASKS[it.form](y) === true : !!kindsOf(t)[kind]; };
  function vapid() { if (!D.vapid || !D.vapid.d) { D.vapid = WP.newKeys(); save(); } return D.vapid; }
  const S = () => o.getS();
  const pn = (pid) => ((S().pool || {})[pid] || {}).n || 'A player';
  const nm = (t) => (t === CM ? 'Commissioner' : o.A.name(S(), t)), whom = (t) => (t === CM ? 'the commissioner' : nm(t));
  const fm = (x) => o.A.fmtM(x);
  // a time in the league's own zone (the overnight pause's): the server doesn't know each manager's
  function when(ms) {
    const tz = ((S().settings || {}).sleep || {}).tz || 'America/New_York', far = Math.abs(ms - Date.now()) > 6 * 864e5 ? { month: 'short', day: 'numeric' } : {};   // (over six days off "Wed" could be either)
    try { return new Date(ms).toLocaleString('en-US', Object.assign({ timeZone: tz, weekday: 'short', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }, far)).replace(',', ''); }
    catch (e) { return new Date(ms).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'; }
  }

  // another room's alerts (the draft's, draft-alerts.js): what it tells whom, and when; everything about how it gets there is here
  const K = o.kit ? o.kit({ A: o.A, S, D, when, save, deliver, CM, gets: (t, k) => gets(t, k) }) : null, HRS = K || o.A, PAGE = K ? K.url : '#/auction-room', word = K ? o.A.say : (x) => x;

  // ---------------------------------------------------------------- what changed: compared with the last look
  let prev = null;
  function snap(X) {
    if (K) return K.snap(X);
    return { id: X.id, v: X.v, status: X.status, mode: X.settings.nomMode, paused: !!X.paused, last: X.last ? 1 + X.last.end : 0, lastAt: X.lastAt ? X.lastAt.at : 0, told: X.lastAt ? X.lastAt.told : 0, turn: X.turn && X.order ? X.order[X.turn.i] || null : null,
      lots: new Map(X.lots.map((L) => [L.id, { by: L.by, bid: L.bid, pid: L.pid }])), seq: X.seq, done: new Map(X.done.map((d) => [d.id + ':' + d.soldAt, { by: d.ret || d.void ? null : d.by, pid: d.pid }])), tok: Object.assign({}, X.tok) };
  }
  // ---- what a stop would lose (alerts-out.json). at: the auction and its version when changes were last looked at, written after every
  // look while anybody has alerts on (a look from longer ago would find what was told since: an email about every player won);
  // out: the alerts not yet taken by a push service. Both are written before anything is sent, in one go
  const FO = path.join(o.dir, 'alerts-out.json'), stampOf = (X) => Object.assign({ id: X.id, c: X.created, r: X.rid || 0, v: X.v }, K ? { ov: X.ov || 0 } : {});   // (ov: a draft's offers between two teams, which move no v)
  let box = { at: null, out: [] }, todo = [];
  const saveBox = () => { if (!noSave) try { put(FO, box); } catch (e) { console.error('alerts-out.json not saved (' + (e.code || e.message) + ')'); } };
  function mark() { box.at = S() ? stampOf(S()) : null; saveBox(); }
  function begin() {
    let was = null; try { was = JSON.parse(fs.readFileSync(FO, 'utf8')); } catch (e) { /* none yet */ }
    const X = S(), a = was && was.at, here = !!(X && a && a.id === X.id && a.c === X.created && a.r === (X.rid || 0));
    Object.keys(D.teams).forEach((t) => { const q = D.teams[t].q; if (q && q.going) { q.pend = q.going.filter((y) => !(q.pend || []).some((z) => z.k === y.k)).concat(q.pend || []); delete q.going; } });   // (an email the stop cut off goes with the next one)
    if (!here) { reset(); return; }
    const p = (a.v < X.v || K && (a.ov || 0) < (X.ov || 0)) && o.past ? o.past(a.v, snap, K ? a.ov || 0 : undefined) : null; prev = p || snap(X); track();
    // (n goes along: a phone that had it already shows it without a second buzz, assets/push-sw.js)
    (Array.isArray(was.out) ? was.out : []).forEach((e) => { const it = e && D.teams[e.t] && e.it && (e.it.long ? e.it : fresh(e.t, e.it)); if (it) out(e.t, it, e.n); });
    if (p) scan();
    pauseNews(); go(); mark();   // (a pause the look above found is told by it, not twice)
  }
  function reset() { prev = S() ? snap(S()) : null; fseq = 0; box.out = []; todo = []; mark(); track(); pauseNews(); go(); }
  const pauseKey = (X) => X.id + ':' + X.paused.at + (X.paused.rs ? ':' + X.paused.rs : '');
  function pauseItem(X) {
    // (the server's own notes give times in UTC, for its records: here in the league's zone, like every other alert)
    const why = String(X.paused.why || '').replace(/\.\s*$/, '').replace(/ ?\((\d{4}-\d\d-\d\d) (\d\d:\d\d) to (?:\d{4}-\d\d-\d\d )?\d\d:\d\d UTC\)/, (x, d, t) => ' (from ' + when(Date.parse(d + 'T' + t + ':00Z')) + ')');
    return { k: 'room', form: 'pause', rs: /^Restored from a backup/.test(why) ? 1 : 0, ic: '⏸', t: 'The auction is paused' + (/^Restored from a backup/.test(why) ? ': it was put back to an earlier copy, so later bids don\'t count. Check the players you lead and your max bids' : why ? ': ' + why : '') + (/clocks (are )?stopped/i.test(why) ? '' : '. Clocks are stopped') };
  }
  // paused by the server itself and not told yet: it came back after an outage, or the auction was put back from a backup. Both
  // happen before the next look for changes, which would find nothing new (D.paused: the last pause told, so a restart says it once)
  function pauseNews() {
    const X = S(); if (K || !X || X.status !== 'live' || !X.paused || !X.paused.auto || D.paused === pauseKey(X)) return;
    D.paused = pauseKey(X); save();
    X.teams.forEach((x) => deliver(x.t, 'room', pauseItem(X)));
  }
  // a lot's alert, said as it stands now (when it is sent, and again when an email goes later)
  const lotText = (form, t, L) => Object.assign({ pid: L.pid }, lotWords(form, t, L));
  function lotWords(form, t, L) {
    const lead = L.by === t, at = fm(L.bid) + ', ends ' + when(L.ends);
    if (form === 'max') return lead ? { ic: '🤖', t: pn(L.pid) + ' is up: your max bid leads at ' + at } : { ic: '⚠️', t: pn(L.pid) + ' is up and your max bid doesn\'t lead: ' + nm(L.by) + ' is at ' + at };
    if (form === 'want') return { ic: '★', t: pn(L.pid) + ' (on your list) is up for bids: ' + (lead ? 'you lead at ' : nm(L.by) + ' leads at ') + at };
    if (form === 'soon') {
      const X = S(), now = Date.now(), m = Math.round(o.A.awakeBetween(X.settings, now, L.ends) / 6e4);
      return { ic: '⏳', t: (m > 50 ? 'About an hour' : m > 1 ? m + ' minutes' : 'A minute') + ' left on ' + pn(L.pid) + (L.ends - now > (m + 2) * 6e4 ? ' (the overnight pause not counted)' : '') + (inBids(X, L, t) ? ', and you were outbid: ' : (D.teams[t].want || []).indexOf(L.pid) >= 0 ? ', on your list: ' : ', and your max doesn\'t lead: ') + nm(L.by) + ' leads at ' + at };
    }
    if (form === 'home') return { ic: '🏠', t: pn(L.pid) + ' is up for bids, and you have his hometown discount (you pay ' + S().settings.htdPct + '% less than your bid). ' + (lead ? 'You lead at ' : nm(L.by) + ' leads at ') + at };
    if (form === 'q') return { ic: '📋', t: pn(L.pid) + ', next in your queue, is up for bids: ' + (lead ? 'you lead at ' : nm(L.by) + ' leads at ') + at };
    const m = o.A.myMax(S(), t, L.pid), held = o.A.maxHeld(S(), t, L, m);   // (its max there is higher, but the money or the spot went to somebody else)
    return { ic: '⚠️', t: 'Outbid on ' + pn(L.pid) + ': ' + nm(L.by) + ' leads at ' + at + (held ? '. Your max of ' + fm(m) + ' stopped: ' + held : '') };
  }
  // a team that hid him (Room: "Hide him from my list") isn't after him: nothing about him, until it bids on him or stars him again
  const hid = (t, id, pid) => { const h = ((D.teams[t] || {}).hide || {})[pid]; return !!h && !(S().maxes[t] || {})[pid] && !S().log.some((e) => e.l === id && e.t === t && e.at >= h && !e.u && /^(open|bid|auto|cm)$/.test(e.k)); };
  function scan() {
    const X = S(); if (!X) { prev = null; return; }
    const cur = snap(X);
    if (!prev || prev.id !== X.id || cur.v < prev.v) { prev = cur; return; }
    if (cur.v === prev.v && !(K && cur.ov !== prev.ov)) return;
    const ev = [], P = prev; prev = cur;
    if (K) { K.events(P, cur, X).forEach((e) => deliver(e[0], e[1], e[2])); if (todo.length) go(); else if (Object.keys(D.teams).some(reach)) mark(); return; }
    const inLeague = (t) => !!t && X.teams.some((x) => x.t === t);
    // what the commissioner did since the last look, by lot: an undone bid or a sale taken back is said as that
    const did = {};
    for (let i = X.log.length - 1; i >= 0 && X.log[i].s > P.seq; i--) { const e = X.log[i]; if (e.l && /^(undo|void|unsold|reopen)$/.test(e.k) && !did[e.l]) did[e.l] = e.k;
      if (e.k === 'trade' || e.k === 'untrade') [e.t, e.t2].filter(inLeague).forEach((t) => ev.unshift([t, 'won', { k: 'trade:' + e.s, ic: '🔁', t: 'The commissioner ' + (e.k === 'trade' ? 'entered your trade: ' : 'took back your trade: ') + e.x }])); }
    cur.lots.forEach((c, id) => {
      const p = P.lots.get(id), L = X.lots.find((x) => x.id === id);
      if (!p) {
        if (L.q && inLeague(L.nomBy)) ev.push([L.nomBy, 'turn', Object.assign({ k: 'q:' + id, lot: id, form: 'q' }, lotText('q', L.nomBy, L))]);
        // put up: the hometown team, and every team that had set a max on him before
        // (no discount in this auction, or a team that turned the hometown alert off: it hears of its max or its list instead)
        const h0 = X.settings.htdPct ? o.A.htdTeam(X, c.pid) : null, ht = h0 && goes(h0, 'home', { form: 'home', pid: c.pid }) ? h0 : null;
        if (inLeague(ht) && ht !== L.nomBy && !hid(ht, id, c.pid)) ev.push([ht, 'home', Object.assign({ k: 'home:' + id, lot: id, form: 'home' }, lotText('home', ht, L))]);
        X.teams.forEach((x) => {
          const m = (X.maxes[x.t] || {})[c.pid];
          if (!m || x.t === L.nomBy || x.t === ht) return;
          ev.push([x.t, 'bids', Object.assign({ k: 'ob:' + id, lot: id, form: 'max' }, lotText('max', x.t, L))]);
        });
        // ★ on a team's list, put up by another team (a max or the hometown alert says it already)
        X.teams.forEach((x) => {
          const w = (D.teams[x.t] || {}).want;
          if (!w || w.indexOf(c.pid) < 0 || x.t === L.nomBy || x.t === ht || (X.maxes[x.t] || {})[c.pid] || hid(x.t, id, c.pid)) return;
          ev.push([x.t, 'want', Object.assign({ k: 'want:' + id, lot: id, form: 'want' }, lotText('want', x.t, L))]);
        });
      } else if (p.by && p.by !== c.by && did[id] === 'undo') {
        [p.by, c.by].filter(inLeague).forEach((t) => ev.push([t, 'bids', { k: 'fix:' + id, ic: '↩️', t: 'The commissioner undid the last bid on ' + pn(c.pid) + ': ' + (c.by === t ? 'you lead at ' : nm(c.by) + ' leads at ') + fm(c.bid) + ', ends ' + when(L.ends) }]));
      } else if (p.by && p.by !== c.by && inLeague(p.by)) {
        ev.push([p.by, 'bids', Object.assign({ k: 'ob:' + id, lot: id, form: 'out' }, lotText('out', p.by, L))]);
      }
    });
    P.lots.forEach((p, id) => { if (!cur.lots.has(id) && did[id] === 'void' && inLeague(p.by)) ev.push([p.by, 'bids', { k: 'fix:' + id, ic: '🚫', t: 'The commissioner took ' + pn(p.pid) + ' down: your bid is gone' }]); });
    const fixed = new Set();   // sales corrected for the same team: said once
    P.done.forEach((w, k) => {
      const id = k.slice(0, k.lastIndexOf(':')); if (!inLeague(w.by) || (did[id] !== 'unsold' && did[id] !== 'reopen')) return;
      const now = X.done.filter((d) => d.pid === w.pid && !d.ret && !d.void).pop();
      if (now && now.by === w.by) fixed.add(now.id);
      ev.push([w.by, 'won', { k: 'fix:' + id, ic: '↩️', t: did[id] === 'reopen' ? 'The commissioner put ' + pn(w.pid) + ' back up for bids: he isn\'t yours yet' : now ? 'The commissioner corrected the sale of ' + pn(w.pid) + ': ' + (now.by === w.by ? 'yours' : nm(now.by)) + ' for ' + fm(now.bid) + ', ' + now.term + (now.term === 1 ? ' year' : ' years') : 'The commissioner took back the sale of ' + pn(w.pid) + ': he\'s in the pool again' }]);
    });
    X.done.forEach((d) => {
      if (P.done.has(d.id + ':' + d.soldAt) || d.ret || d.void || !inLeague(d.by) || fixed.has(d.id)) return;
      ev.push([d.by, 'won', { k: 'won:' + d.id, ic: '✅', t: 'You won ' + pn(d.pid) + ' for ' + fm(d.bid) + (d.htd ? ' (you pay ' + fm(d.pay) + ' with the hometown discount)' : '') + ': ' + d.term + (d.term === 1 ? ' year' : ' years') }]);
    });
    // (not while it's paused: the team on the clock hears when the auction runs again, with its new time)
    if (cur.turn && !cur.paused && (cur.turn !== P.turn || P.paused) && cur.status === 'live' && inLeague(cur.turn)) ev.push([cur.turn, 'turn', { k: 'turn', ic: '🎯', t: 'Your turn to nominate' + (X.turn.ends ? ', by ' + when(X.turn.ends) : '') }]);
    // a slow auction (nominations): a team that had none left gets one back (a lot closed, or the commissioner gave one),
    // so it can put a player up again; the auction moves on as fast as teams hear about it
    // (not after the last players were called: nobody can use one)
    if (X.settings.nomMode === 'tokens' && !cur.last && cur.status === 'live' && P.status === 'live') {
      X.teams.forEach((x) => {
        const a = (P.tok || {})[x.t] || 0, b = cur.tok[x.t] || 0;
        if (a === 0 && b > 0) ev.push([x.t, 'turn', { k: 'tok', form: 'tok', ic: '🎯', t: 'You can put a player up again (' + b + ' nomination' + (b === 1 ? '' : 's') + ')' }]);
      });
    }
    // turns gone: a queue that waited for its team's turn to run out puts nobody up any more, and the team may be counting on it
    if (P.mode === 'turns' && cur.mode === 'tokens' && cur.status !== 'done') X.teams.forEach((x) => {
      const q = o.A.queue(X, x.t);
      if (q && q.on === 'late' && q.items.length) ev.push([x.t, 'turn', { k: 'late', form: 'late', ic: '📋', t: 'Nominations aren\'t by turns any more, so your queue (set for "only if my turn runs out") puts nobody up. Open the room and choose again under Nomination queue' }]);
    });
    const all = (it) => X.teams.forEach((x) => ev.push([x.t, 'room', Object.assign({}, it)]));
    if (cur.status === 'live' && P.status === 'setup') all({ k: 'room', form: 'open', ic: '🔨', t: 'The auction is open: players can be put up and bid on' + (cur.lastAt ? '. Last players ' + when(cur.lastAt) + ': nobody new goes up after that' : '') });
    // (opened again after the end: whoever left then isn't looking any more. With the player put back up, if there is one)
    if (cur.status === 'live' && P.status === 'done') { const L = X.lots.find((x) => did[x.id] === 'reopen'); all({ k: 'room', ic: '🔨', t: 'The commissioner opened the auction again' + (L ? ': ' + pn(L.pid) + ' is back up for bids at ' + fm(L.bid) + ', ends ' + when(L.ends) : '') }); }
    if (cur.status === 'done' && P.status !== 'done') all({ k: 'room', ic: '🏁', t: 'The auction is over' });
    else if (cur.paused && !P.paused) { D.paused = pauseKey(X); save(); all(pauseItem(X)); }
    else if (!cur.paused && P.paused && cur.status === 'live') all({ k: 'room', form: 'resume', ic: '▶️', t: 'The auction is running again: the clocks have restarted' });
    // (with nobody up it's over within the second: that alert says it)
    if (cur.status === 'live' && P.status === 'live' && cur.last && cur.last !== P.last && (cur.lots.size || cur.last === 1)) all({ k: 'last', ic: '🏁', t: 'Last players: nobody new goes up' + (cur.last > 1 ? ', and the auction ends when the ' + (cur.lots.size === 1 ? 'one who\'s up is' : cur.lots.size + ' who are up are') + ' sold' : ' for now') });
    else if (cur.status === 'live' && !cur.last && P.last) all({ k: 'last', ic: '🔨', t: 'Teams can put players up again' });
    // a time set for them: told when it's set or moved, taken back, and once more shortly before (the auction's own reminder: a
    // manager with the room closed has until then to put somebody up). One notification and one line in an email, the newest
    else if (cur.status !== 'done' && !cur.last && P.status === cur.status) {
      if (cur.lastAt && cur.lastAt !== P.lastAt) all({ k: 'last', form: 'lastat', to: cur.lastAt, ic: '🏁', t: 'Last players ' + when(cur.lastAt) + (P.lastAt ? ' (it was ' + when(P.lastAt) + ')' : '') + ': nobody new goes up after that' });
      else if (cur.lastAt && cur.told && !P.told) all({ k: 'last', form: 'lastat', to: cur.lastAt, ic: '🏁', t: 'Soon: last players ' + when(cur.lastAt) + '. Put up anybody you still want before then' });
      else if (P.lastAt && !cur.lastAt) all({ k: 'last', ic: '🔨', t: 'There\'s no set time for the last players any more: teams can go on putting players up' });
    }
    ev.forEach((e) => deliver(e[0], e[1], e[2])); if (todo.length) go(); else if (Object.keys(D.teams).some(reach)) mark();
  }
  // contract calls a team hasn't made, told once in the last day before they close (again if the deadline moves later)
  const toMake = (X, t) => (X.calls || []).filter((c) => c.t === t && c.pick == null).length;
  const closes = (X) => (X.settings.callsWho === 'cm' ? 0 : Math.min(X.settings.callsBy || Infinity, X.settings.startAt || Infinity));
  function due() {
    const X = S(), now = Date.now(); if (!X || X.status !== 'setup' || !X.calls || !X.calls.length) return;
    const by = closes(X); if (!(by > now) || by - now > DUE_MS || (D.due && D.due.id === X.id && D.due.by >= by)) return;
    D.due = { id: X.id, by }; save();
    X.teams.forEach((x) => { const n = toMake(X, x.t); if (n) deliver(x.t, 'calls', { k: 'calls', url: '#/auction-calls', ic: '✍️', t: n + ' contract call' + (n === 1 ? '' : 's') + ' to make by ' + when(by) + ': keep or let go. One you don\'t make ' + (X.settings.callsDef === 'pool' ? 'lets the player go' : 'goes by the default') }); });
  }
  // ---- about an hour left on somebody a team is after and doesn't lead. The hour is his clock's: it stands still overnight.
  // D.soon: who has been told about each player up, until his clock is back over the hour; kept, so a restart says nothing twice
  const inBids = (X, L, t) => X.log.some((e) => e.l === L.id && e.t === t && !e.u && /^(open|bid|auto|cm)$/.test(e.k));
  const soonOn = (X) => !!X && X.status === 'live' && X.settings.openSecs >= SLOW_SECS;
  const inHour = (X, L, now) => o.A.awakeBetween(X.settings, now, L.ends) <= SOON_MS;
  function told(id, t) { if (!D.soon || D.soon.id !== S().id) D.soon = { id: S().id, l: {} }; const l = D.soon.l[id] = D.soon.l[id] || []; if (l.indexOf(t) >= 0) return false; l.push(t); return true; }
  function soon() {
    const X = S(), now = Date.now(); if (!X || X.paused) return;
    let ch = 0; const l = D.soon ? D.soon.l : {}, on = soonOn(X), up = new Map(X.lots.map((L) => [L.id, L]));
    Object.keys(l).forEach((id) => { if (D.soon.id !== X.id || !up.has(id) || !inHour(X, up.get(id), now)) { delete l[id]; ch = 1; } });
    if (on && !o.A.asleep(X.settings, now)) X.lots.forEach((L) => {
      if (L.ends <= now || !inHour(X, L, now)) return;
      X.teams.forEach((x) => {
        const t = x.t, d = D.teams[t]; if (!d || t === L.by || !goes(t, 'soon', { form: 'soon', pid: L.pid }) || (l[L.id] || []).indexOf(t) >= 0) return;
        if ((d.want || []).indexOf(L.pid) < 0 && !(X.maxes[t] || {})[L.pid] && !inBids(X, L, t) || hid(t, L.id, L.pid)) return;
        told(L.id, t); ch = 1;
        deliver(t, 'soon', Object.assign({ k: 'soon:' + L.id, lot: L.id, form: 'soon', ttl: Math.max(60, Math.round((L.ends - now) / 1000)) }, lotText('soon', t, L)));
      });
    });
    if (ch) save();
  }
  // ---- nominations a team has and hasn't used, since when (D.free.at): from the moment it gets one after having none, and again
  // from each player it puts up. The time the auction stands paused doesn't count. Worked out before every change goes out
  let fseq = 0;
  function track() {
    const X = S(), now = Date.now(); if (!X || K) return;
    const was = JSON.stringify(D.free || null), f = D.free && D.free.id === X.id ? D.free : (D.free = { id: X.id, at: {}, nag: {}, pause: 0 });
    if (X.status !== 'live' || X.settings.nomMode !== 'tokens' || X.last) { f.at = {}; f.pause = 0; }
    else {
      if (f.pause && !X.paused) { Object.keys(f.at).forEach((t) => { f.at[t] = Math.min(now, f.at[t] + now - f.pause); }); f.pause = 0; }
      const put = {}; if (fseq > X.seq) fseq = 0;
      for (let i = X.log.length - 1; i >= 0 && X.log[i].s > fseq; i--) { const e = X.log[i]; if (e.k === 'open' && !put[e.t]) put[e.t] = e.at; }
      X.teams.forEach(({ t }) => {
        if (!((X.tok[t] || 0) > 0 && o.A.canTurn(X, t))) delete f.at[t];
        else f.at[t] = Math.max(f.at[t] || (put[t] && fseq ? put[t] : now), put[t] || 0);
      });
      if (X.paused && !f.pause) f.pause = X.paused.at || now;
    }
    fseq = X.seq; if (JSON.stringify(f) !== was) save();
  }
  // {team: {at, n: how many, nag: when it was last reminded}}. Who has a nomination is on everybody's Teams page already
  function free() { const X = S(), f = D.free, r = {}; if (X && f && f.id === X.id) Object.keys(f.at).forEach((t) => { r[t] = { at: f.at[t], n: X.tok[t] || 0, nag: f.nag[t] || undefined }; }); return r; }
  let nagN = 0;
  // does an alert of this kind get to anybody of the team's: a device or an email, and the kind not switched off
  const reach = (t) => (webOn && live(t).length > 0) || !!(mailOn && D.teams[t].mail && D.teams[t].mail.ok), gets = (t, kind) => !!(D.teams[t] && kindsOf(t)[kind] && reach(t));
  function remind() {
    const X = S(), now = Date.now(), no = (err) => ({ code: 409, err });
    if (!X || !X.settings.remind) return no('This auction has no reminders: they are switched on under Bid rules and settings, Nominations');
    if (X.settings.nomMode !== 'tokens') return no('Teams nominate in turns here: nobody has a nomination waiting');
    if (X.status !== 'live' || X.last || X.paused) return no(X.paused ? 'The auction is paused' : 'Nobody can put a player up right now');
    track(); const f = D.free, able = Object.keys(f.at).filter((t) => !o.A.canNominate(X, t, now)), l = able.filter((t) => now - f.at[t] >= NAG_FREE && now - (f.nag[t] || 0) >= NAG_MS);
    if (!l.length) return no(able.length || !Object.keys(f.at).length ? 'No team to remind: one gets a reminder after an hour, and at most every 12 hours' : o.A.canNominate(X, Object.keys(f.at)[0], now));
    // only a team it gets to counts as reminded; how many it doesn't get to is said, not which ones
    const to = l.filter((t) => gets(t, 'nag')), miss = l.length - to.length;
    if (!to.length) return no('No reminder went out: ' + (miss === 1 ? 'the one team that is due for it has no alerts on, or has switched reminders off. Write to it' : 'the ' + miss + ' teams that are due for it have no alerts on, or have switched reminders off. Write to them') + ' yourself');
    to.forEach((t) => { f.nag[t] = now; }); nagN++; save();
    to.forEach((t) => { const n = X.tok[t], h = Math.floor((now - f.at[t]) / 36e5); deliver(t, 'nag', { k: 'nag', form: 'nag', url: '#/auction-room?nom=1', ic: '🎯', t: 'A reminder from the commissioner: you can put a player up (' + n + ' nomination' + (n === 1 ? '' : 's') + ', free for ' + (h < 48 ? h + ' h' : Math.floor(h / 24) + ' days') + ')' }); }); go();
    return { teams: to, miss };
  }
  // every minute: what the clock brings, with nobody doing anything
  function minute() { (K ? [K.minute, quietOver, go] : [due, soon, quietOver, go]).forEach((f) => { try { f(); } catch (e) { console.error('alerts:', e.stack || e); } }); }
  if (webOn || mailOn) setInterval(minute, Math.min(6e4, Math.max(100, GAP / 4))).unref();
  function deliver(t, kind, it) {
    if (!D.teams[t] || !goes(t, kind, it)) return;
    // outbid (or put up) in his last hour: that alert says who leads and when he ends, so no second one a moment later
    if (it.lot && it.form !== 'soon' && soonOn(S())) { const L = S().lots.find((y) => y.id === it.lot); if (L && inHour(S(), L, Date.now()) && told(L.id, t)) save(); }
    it.kind = kind; it.at = Date.now();
    if (webOn && live(t).length) out(t, it);
    if (mailOn && D.teams[t].mail && D.teams[t].mail.ok) queue(t, it);
  }

  function out(t, it, n) { const e = { n: n || crypto.randomBytes(6).toString('hex'), t, it }; box.out.push(e); todo.push(e); }
  // everything since the last time, once it's written down: to the phones, or kept for the end of a team's quiet hours
  function go() {
    if (!todo.length) return;
    const l = todo, off = (e) => { box.out = box.out.filter((x) => x !== e); }; let held = 0; todo = []; mark();
    l.forEach((e) => { if (!e.it.long && quietNow(e.t)) { hold(e.t, e.it); off(e); held = 1; } else webSend(e.t, e.it, null, e.n).then(() => { off(e); saveBox(); }); });
    if (held) saveBox();
  }

  // ---- quiet hours, a team's own (quiet: {on, from, to, tz}, minutes after midnight in its zone): notifications wait in x.held,
  // emails in their batch (flush), and what still matters goes as one message when they end
  const quietNow = (t) => { const q = (D.teams[t] || {}).quiet; return !!(q && q.on) && HRS.asleep({ sleep: q }, Date.now()); };
  const AGAIN = { form: 'resume', ic: '▶️', t: 'The auction was put back to an earlier copy and is running again: check the players you lead and your max bids' };
  function hold(t, it) {
    if (!live(t).length) return;
    const x = D.teams[t], h = x.held || [], same = (y) => y.k === it.k && (y.form === 'open') === (it.form === 'open'), was = h.find((y) => y.form === 'pause');
    // paused and running again in one night: nothing to say, unless later bids went with it
    if (it.form === 'resume' && was) { x.held = h.filter((y) => y !== was); if (was.rs) x.held.push(Object.assign({}, it, AGAIN)); save(); return; }
    // (a sale taken back or corrected says it all)
    x.held = h.filter((y) => !same(y) && !(it.k.indexOf('fix:') === 0 && y.k === 'won:' + it.k.slice(4))).concat([it]).slice(-60); save();
  }
  // one line for each player, the one that matters most; first what can still be acted on
  const RANK = ['out', 'soon', 'max', 'q', 'home', 'want'], ORDER = ['bids', 'soon', 'turn', 'nag', 'calls', 'home', 'want', 'won', 'room'];
  function oneEach(list) {
    const r = (y) => RANK.indexOf(y.form || 'out');
    return list.filter((y, i) => !y.lot || !list.some((z, j) => z.lot === y.lot && (r(z) < r(y) || (r(z) === r(y) && j > i))));
  }
  function quietOver() {
    if (!S()) return;
    Object.keys(D.teams).forEach((t) => {
      const x = D.teams[t]; if (!x.held || quietNow(t)) return;
      const l = oneEach(x.held.filter((y) => goes(t, y.kind, y)).map((y) => fresh(t, y)).filter(Boolean)), from = HRS.hhmm((x.quiet || {}).from || 0), ORD = K ? K.ORDER : ORDER;
      delete x.held; save();
      if (l.length < 2) { if (l.length) out(t, l[0]); return; }
      const at = (y) => (y.gone ? ORD.length : ORD.indexOf(y.kind));
      l.sort((a, b) => at(a) - at(b) || a.at - b.at);
      let txt = 'Since ' + from + ', ' + l.length + ' alerts:', n = 0;
      for (const y of l) { const s = '\n' + (y.ic ? y.ic + ' ' : '') + y.t; if (txt.length + s.length > 800) break; txt += s; n++; }
      if (n < l.length) txt += '\n…and ' + (l.length - n) + ' more: open the room';
      out(t, { k: 'quiet', kind: 'bids', t: txt, long: 1 });
    });
  }

  // ---------------------------------------------------------------- Web Push
  const live = (t) => {
    const x = D.teams[t]; if (!x || !x.web) return [];
    const ok = x.web.filter((s) => o.sessOk(s.sid, t));
    if (ok.length !== x.web.length) { x.web = ok; save(); }
    return ok;
  };
  const sent = new Map();   // team -> times of the last pushes (a runaway loop can't flood a phone)
  function webSend(t, it, only, n) {
    let subs = live(t); if (only) subs = subs.filter((s) => s.sid === only);
    if (!subs.length) return Promise.resolve(0);
    const now = Date.now(), recent = (sent.get(t) || []).filter((x) => now - x < 6e5);
    if (recent.length >= 60 && !it.test) { console.error('alerts: over 60 notifications in 10 minutes for ' + t + ', the rest held back'); return Promise.resolve(0); }
    recent.push(now); sent.set(t, recent);
    const msg = { title: ((S() && S().settings.name) || word('Auction')) + (it.test ? '' : ' · ' + nm(t)), body: ((it.ic ? it.ic + ' ' : '') + it.t).slice(0, it.long ? 900 : 300), url: it.url || PAGE + (it.lot && !K ? '?lot=' + encodeURIComponent(it.lot) : ''), tag: sha(t + '|' + it.k).slice(0, 24), n };
    return Promise.all(subs.map((s) => WP.send(s, msg, { keys: vapid(), subject: o.subject, urgent: it.kind !== 'room', ttl: it.ttl || 172800 }).then((r) => {
      if (r.ok) { stat.push++; s.last = Date.now(); return 1; }
      stat.pushFail++; stat.err = scrub(r.err || 'push service answered ' + r.status); stat.errAt = Date.now();
      if (r.gone) { stat.gone++; const x = D.teams[t]; if (x) { x.web = (x.web || []).filter((y) => y.endpoint !== s.endpoint); save(); } }
      return 0;
    }, (e) => { stat.pushFail++; stat.err = scrub(e && e.message); stat.errAt = Date.now(); return 0; }))).then((a) => a.reduce((n, x) => n + x, 0));
  }

  // ---------------------------------------------------------------- email: batches
  function queue(t, it) {
    const x = team(t), q = x.q = x.q || { pend: [], last: 0, day: '', n: 0 };
    if (it.form === 'resume' && q.pend.some((y) => y.form === 'pause' && y.rs)) it = Object.assign({}, it, AGAIN);   // (paused by a restore: it takes that line's place)
    q.pend = q.pend.filter((y) => y.k !== it.k).concat([it]).slice(-60);
    save();
  }
  // an alert as it stands when the email goes: an outbid that's no longer true is dropped, one on a player sold since
  // says who got him (a team's own win has its own line), a turn that has passed is dropped
  function fresh(t, it) {
    const X = S(); if (!X) return null;
    if (K) return K.fresh(t, it, X);
    if (it.lot) {
      const L = X.lots.find((l) => l.id === it.lot), who = L || X.done.find((d) => d.id === it.lot);
      if (who && /^(want|home|soon)$/.test(it.form) && hid(t, it.lot, who.pid)) return null;
      if (who && it.form === 'want' && ((D.teams[t] || {}).want || []).indexOf(who.pid) < 0) return null;   // (off the list since)
      // an outbid fixed since is left out; a max, list or queue alert is said as it stands. (An hour left: not when the team
      // leads now, or a bid gave him more: then it's told again)
      if (L && it.form === 'soon' && !inHour(X, L, Date.now())) return null;
      if (L) return /^(out|soon)$/.test(it.form || 'out') && L.by === t ? null : Object.assign({}, it, lotText(it.form || 'out', t, L));
      const d = X.done.filter((y) => y.id === it.lot && !y.ret && !y.void).pop();
      if (!d || d.by === t) return null;
      return Object.assign({}, it, { gone: 1, ic: '🔨', t: pn(d.pid) + ' went to ' + nm(d.by) + ' for ' + fm(d.bid) });
    }
    if (it.form === 'pause' && !X.paused) return it.rs ? Object.assign({}, it, AGAIN) : null;
    if (/^won:/.test(it.k)) return X.done.some((d) => d.id === it.k.slice(4) && d.by === t && !d.ret && !d.void) ? it : null;   // (taken back or corrected since: that has a line of its own)
    if (it.form === 'lastat') return X.lastAt && X.lastAt.at === it.to ? it : null;   // moved, taken back or come: another alert says so
    if (it.kind === 'calls') return X.status === 'setup' && toMake(X, t) ? it : null;
    if (it.form === 'tok') return X.status === 'live' && !X.last && (X.tok[t] || 0) > 0 ? it : null;   // used already: nothing to say
    if (it.form === 'nag') { const w = free()[t]; return X.settings.remind && w && w.at <= it.at && !X.paused ? it : null; }   // put somebody up since
    if (it.form === 'late') { const q = o.A.queue(X, t); return X.settings.nomMode === 'tokens' && q && q.on === 'late' && q.items.length ? it : null; }   // chosen again already
    if (it.kind === 'turn') return X.turn && X.order[X.turn.i] === t && X.status === 'live' ? it : null;
    return it;
  }
  const busy = new Set();
  function mailOut(to, subject, text) {
    return Promise.race([MAIL.send(o.smtp, { from: o.mailFrom, fromName: (S() && S().settings.name) || word('Dynasty Puck auction'), to, subject, text }),
      new Promise((r, j) => setTimeout(() => j(new Error('the mail server took over a minute')), 6e4).unref())])
      .then(() => { stat.mail++; return true; }, (e) => { stat.mailFail++; stat.err = scrub(e && (e.message || e)); stat.errAt = Date.now(); console.error('email:', stat.err); return false; });
  }
  const roomLink = () => (o.siteUrl ? o.siteUrl + PAGE : word('the Auction room page'));
  function flush() {
    if (!mailOn || !S()) return;
    const now = Date.now(), today = new Date().toISOString().slice(0, 10);
    Object.keys(D.teams).forEach((t) => {
      const x = D.teams[t], q = x.q;
      if (!q || !q.pend.length || busy.has(t)) return;
      if (!x.mail || !x.mail.ok) { delete x.q; save(); return; }
      if (quietNow(t)) return;
      if (q.day !== today) { q.day = today; q.n = 0; }
      if (q.n >= MAIL_DAY) return;
      const oldest = Math.min.apply(null, q.pend.map((y) => y.at));
      if (now < (q.last || 0) + GAP || now - oldest < Math.min(GAP, 6e4)) return;   // a burst goes in one email
      const pend = oneEach(q.pend.filter((y) => goes(t, y.kind, y)).map((y) => fresh(t, y)).filter(Boolean));
      const was = q.pend; q.pend = [];
      if (!pend.length) { save(); return; }
      const name = S().settings.name || word('Auction'), one = pend.length === 1, clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
      const subject = clip(name + ' · ' + nm(t) + ': ' + (one ? pend[0].t : pend.length + ' alerts (' + pend[0].t + ')'), 150);
      const text = (t === CM ? 'For the commissioner' : word('The auction for ') + nm(t)) + ':\n\n' + pend.slice(0, 30).map((y) => (y.ic ? y.ic + ' ' : '') + y.t).join('\n\n') +
        (pend.length > 30 ? '\n\n…and ' + (pend.length - 30) + ' more' : '') + '\n\nThe room: ' + roomLink() +
        '\n\n--\nYou get this because ' + (t === CM ? 'the commissioner' : 'a manager of ' + nm(t)) + ' turned on email alerts for this address in the ' + word('auction room') + '. Choose what is sent, or stop them, ' + (K ? 'with the 🔔 in the room' : 'from the room\'s 🔔 Alerts') + '.\n';
      q.last = now; q.n++; q.going = was; busy.add(t); save();
      mailOut(x.mail.to, subject, text).then((okd) => {
        delete q.going; if (okd || D.teams[t] !== x || !x.q) { save(); return; }
        // not sent: back in the queue, to go with the next batch a gap later (it still counts toward the day's 40, so an
        // address that keeps bouncing isn't tried all day)
        x.q.pend = was.filter((y) => !x.q.pend.some((z) => z.k === y.k)).concat(x.q.pend).slice(-60); save();
      }).catch((e) => console.error('email alerts:', e.stack || e)).then(() => busy.delete(t));
    });
  }
  if (mailOn) setInterval(() => { try { flush(); } catch (e) { console.error('email alerts:', e.stack || e); } }, Math.min(6e4, Math.max(100, GAP / 4))).unref();

  // ---------------------------------------------------------------- what the room shows, and changes
  // (the commissioner's reminder is a choice only in an auction set to have it)
  const offered = (k, t) => { const r = Object.assign({}, k); if (K) return K.offered(r, t); if (!S() || !S().settings.remind) delete r.nag; return r; };
  // a browser has one push address: somebody signed in as a team and as the commissioner uses it for both, and switching one off must not
  // end the other
  const both = (sess) => Object.keys(D.teams).some((u) => u !== sess.t && (u === CM || sess.t === CM) && live(u).some((s) => s.sid === sess.sid));
  function view(sess) {
    const x = D.teams[sess.t] || {}, subs = webOn ? live(sess.t) : [];
    return { ok: true, web: { avail: webOn, key: webOn ? WP.pubOf(vapid()) : undefined, on: subs.some((s) => s.sid === sess.sid), also: both(sess) || undefined, n: subs.length, max: WEB_MAX },
      mail: { avail: mailOn, to: x.mail ? mask(x.mail.to) : '', ok: !!(x.mail && x.mail.ok), wait: !!(x.mail && !x.mail.ok), gap: GAP },
      kinds: offered(kindsOf(sess.t), sess.t), names: offered(K ? K.KINDS : KINDS, sess.t), quiet: x.quiet || { on: false, from: 1380, to: 480, tz: '' }, want: (x.want || []).slice(), hide: Object.assign({}, x.hide), tell: Object.keys(x.tell || {}).reduce((m, p) => { const y = x.tell[p]; m[p] = { up: y.up, out: y.out, hour: y.hour }; return m; }, {}), wn: wantN(sess.t) };
  }
  // a number that moves with a team's list (or the players it hides), in its own rooms' view only: its other devices fetch the list again when it does
  const wn = new Map(), wn0 = Date.now(), wantN = (t) => wn.get(t) || wn0;
  const asks = new Map();   // team -> times a code or a test email went out (a team can't make the server spam an address)
  const askOk = (t, n) => { const now = Date.now(), a = (asks.get(t) || []).filter((x) => now - x < 36e5); if (a.length >= n) return false; a.push(now); asks.set(t, a); return true; };
  // (the commissioner's first alerts: the quiet hours of the team they are signed in as too, until they say otherwise)
  const hours = (x, sess) => { const q = (D.teams[sess.own] || {}).quiet; if (!x.quiet && q) x.quiet = Object.assign({}, q); };
  async function post(sess, b) {
    const t = sess.t, fail = (code, err) => ({ code, body: { ok: false, err } }), done = (msg) => ({ code: 200, body: Object.assign(view(sess), msg ? { msg } : {}) });
    if (b.kinds && typeof b.kinds === 'object') {
      const k = {}; Object.keys(K ? K.DEF : DEF).forEach((n) => { if (typeof b.kinds[n] === 'boolean') k[n] = b.kinds[n]; });
      team(t).kinds = Object.assign(kindsOf(t), k); save();
      return done('Saved');
    }
    if (b.quiet && typeof b.quiet === 'object') {
      const q = Object.assign({ on: false, from: 1380, to: 480, tz: '' }, team(t).quiet), min = (v) => Number.isInteger(v) && v >= 0 && v < 1440;
      ['on', 'from', 'to', 'tz'].forEach((n) => { if (b.quiet[n] !== undefined) q[n] = b.quiet[n]; });
      q.on = q.on === true;
      if (!min(q.from) || !min(q.to)) return fail(400, 'Quiet hours are times of day');
      if (q.from === q.to) return fail(400, 'Quiet hours can\'t start and end at the same time');
      try { if (typeof q.tz !== 'string' || !q.tz || q.tz.length > 60) throw new Error('zone'); new Intl.DateTimeFormat('en-US', { timeZone: q.tz }); } catch (e) { return fail(400, 'Unknown time zone'); }
      team(t).quiet = { on: q.on, from: q.from, to: q.to, tz: q.tz }; save(); quietOver(); go();
      return done(q.on ? 'Quiet hours on' : 'Quiet hours off');
    }
    if (b.want && typeof b.want === 'object' && !Array.isArray(b.want)) {
      const X = S(), pool = (X && X.pool) || {}, x = team(t), w = new Set(x.want || []);
      const ks = Object.keys(b.want).slice(0, WANT_MAX);
      // (starred in his last hour: that manager is looking at him)
      if (soonOn(X)) X.lots.forEach((L) => { if (b.want[L.pid] === true && !w.has(L.pid) && inHour(X, L, Date.now())) told(L.id, t); });
      ks.forEach((pid) => { if (b.want[pid] === true && Object.prototype.hasOwnProperty.call(pool, pid)) w.add(pid); else if (b.want[pid] === false) w.delete(pid); });
      if (w.size > WANT_MAX) return fail(400, 'A list holds up to ' + WANT_MAX + ' players');
      if (x.hide) Object.keys(b.want).forEach((pid) => { if (b.want[pid] === true) delete x.hide[pid]; });   // (a star on somebody hidden: after him again)
      // (his bell goes with his star, and a star somebody sets himself stays when the bell goes)
      if (x.tell) ks.forEach((pid) => { if (b.want[pid] === false) delete x.tell[pid]; else if (own(x.tell, pid)) delete x.tell[pid].s; });
      x.want = Array.from(w); save(); wn.set(t, wantN(t) + 1);
      return done('Saved');
    }
    // the bell on one player: {pid: {up, out, hour}}, or {pid: null} for "as everybody else" again. It puts him on the ★ list (s: it was the bell
    // that did), and takes that star back when it goes
    if (b.tell && typeof b.tell === 'object' && !Array.isArray(b.tell)) {
      const X = S(), pool = (X && X.pool) || {}, x = team(t), w = new Set(x.want || []), T = Object.assign({}, x.tell), on = [];
      Object.keys(b.tell).slice(0, WANT_MAX).forEach((pid) => {
        const y = b.tell[pid], was = own(T, pid) ? T[pid] : null;
        if (y === null) { if (was && was.s) w.delete(pid); delete T[pid]; return; }
        if (typeof y !== 'object' || !own(pool, pid)) return;
        T[pid] = { up: y.up === true, out: y.out === true, hour: y.hour === true }; if (was ? was.s : !w.has(pid)) T[pid].s = 1;
        if (!w.has(pid)) { w.add(pid); on.push(pid); }
      });
      if (w.size > WANT_MAX) return fail(400, 'A list holds up to ' + WANT_MAX + ' players');
      if (soonOn(X)) X.lots.forEach((L) => { if (on.indexOf(L.pid) >= 0 && inHour(X, L, Date.now())) told(L.id, t); });   // (looking at him right now, as with a star)
      if (x.hide) Object.keys(b.tell).forEach((pid) => { if (b.tell[pid]) delete x.hide[pid]; });
      x.tell = T; x.want = Array.from(w); save(); wn.set(t, wantN(t) + 1);
      return done('Saved');
    }
    // players up the team doesn't want in its list (its own pages leave them out, and so do its alerts: hid())
    if (b.hide && typeof b.hide === 'object' && !Array.isArray(b.hide)) {
      const pool = (S() && S().pool) || {}, x = team(t), h = Object.assign({}, x.hide);
      Object.keys(b.hide).slice(0, WANT_MAX).forEach((pid) => { if (b.hide[pid] === true && Object.prototype.hasOwnProperty.call(pool, pid)) h[pid] = Date.now(); else if (b.hide[pid] === false) delete h[pid]; });
      x.hide = {}; Object.keys(h).sort((a, c) => h[c] - h[a]).slice(0, WANT_MAX).forEach((pid) => { x.hide[pid] = h[pid]; }); save(); wn.set(t, wantN(t) + 1);
      return done('Saved');
    }
    if (b.sub) {
      if (!webOn) return fail(409, 'This auction server doesn\'t send notifications (it needs a push sender address: --vapid-subject)');
      const s = WP.okSub(b.sub, o.pushHosts);
      if (!s) return fail(400, 'That isn\'t a notification subscription this server can use');
      // a browser gets one team's alerts: the same push address under another team (a shared computer) is dropped there
      Object.keys(D.teams).forEach((u) => { const y = D.teams[u]; if (u !== t && y.web) y.web = y.web.filter((z) => z.endpoint !== s.endpoint || ((u === CM || t === CM) && z.sid === sess.sid)); });
      const x = team(t); if (t === CM) hours(x, sess); x.web = (x.web || []).filter((y) => y.endpoint !== s.endpoint && y.sid !== sess.sid);
      x.web.push(Object.assign(s, { sid: sess.sid, at: Date.now(), dev: String(b.dev || '').replace(/[^\w .,()/-]/g, '').slice(0, 60) }));
      x.web = x.web.slice(-WEB_MAX); save();
      return done('On for this device');
    }
    if (b.off === 'web') { const x = team(t); x.web = (x.web || []).filter((y) => y.sid !== sess.sid); save(); return done('Off for this device'); }
    if (b.test === 'web') {
      if (!live(t).some((s) => s.sid === sess.sid)) return fail(409, 'Notifications aren\'t on for this device');
      const n = await webSend(t, { k: 'test', test: 1, ic: '🔔', t: 'Test: alerts for ' + whom(t) + ' come to this device, with the room closed' }, sess.sid);
      return n ? done('Sent') : fail(502, 'The browser\'s push service didn\'t take it' + (stat.err ? ' (' + stat.err + ')' : '') + ': turn notifications off and on again on this device');
    }
    if (typeof b.email === 'string') {
      if (!mailOn) return fail(409, 'This auction server doesn\'t send email (it needs a mail account: AUCTION_SMTP)');
      const x = team(t), to = b.email.trim().toLowerCase();
      if (!to) { delete x.mail; delete x.q; save(); return done('Email alerts off'); }
      if (!MAIL.okAddr(to)) return fail(400, 'That doesn\'t look like an email address');
      if (!askOk(t, 5)) return fail(429, 'That\'s a lot of codes: wait an hour');
      if (t === CM) hours(x, sess);
      const code = String(crypto.randomInt(1e6)).padStart(6, '0');
      const okd = await mailOut(to, (S().settings.name || word('Auction')) + ': your code ' + code, word('Your code for the auction\'s email alerts (') + whom(t) + '): ' + code + '\n\nType it in the ' + (K ? 'draft room, where you asked for it: press the 🔔 there' : 'room\'s 🔔 Alerts box') + '. It works for a day.\nIf you didn\'t ask for this, ignore this email: nothing is sent to you without the code.\n');
      if (!okd) return fail(502, 'The email didn\'t go (' + stat.err + '). Check the address, or tell the commissioner');
      x.mail = { to, ok: false, code: hm(code + '|' + to), at: Date.now(), tries: 0 }; delete x.q; save();
      return done('Code sent to ' + mask(to));
    }
    if (typeof b.code === 'string') {
      const x = team(t), m = x.mail;
      if (!m || m.ok) return fail(409, 'No code is waiting: type your address first');
      if (Date.now() - m.at > CODE_MS || m.tries >= 6) { delete x.mail; save(); return fail(410, 'That code ran out: ask for a new one'); }
      m.tries++;
      if (hm(b.code.replace(/\D/g, '') + '|' + m.to) !== m.code) { save(); return fail(403, 'That isn\'t the code (' + (6 - m.tries) + ' tries left)'); }
      m.ok = true; delete m.code; delete m.tries; x.q = { pend: [], last: 0, day: '', n: 0 }; save();
      return done('Email alerts on for ' + mask(m.to));
    }
    if (b.test === 'mail') {
      const m = (D.teams[t] || {}).mail;
      if (!mailOn || !m || !m.ok) return fail(409, 'Email alerts aren\'t on');
      if (!askOk(t, 5)) return fail(429, 'That\'s a lot of test emails: wait an hour');
      const okd = await mailOut(m.to, (S().settings.name || word('Auction')) + ' · ' + nm(t) + ': test', word('🔔 Test: the auction\'s alerts for ') + whom(t) + ' come to this address.\n\nThe room: ' + roomLink() + '\n');
      return okd ? done('Test email sent') : fail(502, 'The email didn\'t go (' + stat.err + ')');
    }
    return fail(400, 'Nothing to change');
  }
  // for the commissioner's Devices view: how many teams will hear about things, and how (counts, never the addresses)
  const status = () => {
    const by = {}, all = {};
    Object.keys(D.teams).forEach((t) => { const w = live(t).length, m = !!(D.teams[t].mail && D.teams[t].mail.ok); if (w || m) (t === CM ? all : by)[t] = { web: w, mail: m }; });
    return { web: webOn, mail: mailOn, teams: Object.keys(by).length, by, cm: all[CM], err: stat.err || undefined, errAt: stat.errAt || undefined };
  };
  // access cut (a new team password, "sign out everywhere", another device's password change): the email set up from
  // some device goes too (whoever had the password may have set it), and with a new auction, everything a team set
  function forget(t) {
    const x = D.teams[t]; if (!x || !(x.mail || x.q)) return false;
    delete x.mail; delete x.q; save(); return true;
  }
  function newAuction() { D.teams = {}; delete D.soon; delete D.free; asks.clear(); sent.clear(); busy.clear(); save(); reset(); }
  begin();
  // (a team's choices changed: whatever came before is over for it, or a restart could bring up something older than its alerts)
  const posted = async (sess, b) => { const r = await post(sess, b); if (r.code === 200) mark(); return r; };
  return { scan, reset, view, post: posted, wantN, status, flush, minute, track, free, remind, nagN: () => nagN, forget, newAuction, KINDS: K ? K.KINDS : KINDS };
}
make.CM = CM;
module.exports = make;
