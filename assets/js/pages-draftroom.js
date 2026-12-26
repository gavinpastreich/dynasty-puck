/* Dynasty Puck HQ - the draft room (#/draft-room, "Draft room (try it)" on the Draft Center's Draft day tab): the league's prospect
   draft held live. The team on the clock picks, everybody sees it within a second.
     practice   on this device alone, against computer teams, without any server
     server     the league's draft on tools/auction-server/server.js --room draft, signed in as a team or the commissioner
   How a team hears that it's up (a sound, a notification, an email): pages-draftbell.js, DP.draftBell.
   Both run the same rules (draft-core.js, window.DPD); this file is what is on the screen and the line to the server.
   Two or three players side by side ("Compare"), and offers of picks between two teams ("Offer a trade") stand at the end of the dialogs.
   Facts only: no model value, no projection stands in this room (the owner: "I don't want a ton of information influencing how
   much people value players"). Design and open questions: docs/wip/DRAFT_ROOM.md. Test: tools/test/draftroom_check.js */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, A = window.DPD;
  DP.pages = DP.pages || {};
  var CK = 'dr_conn', PK = 'dr_practice', UK = 'dr_url';
  // the room that is open: { mode, v: the draft as this device sees it (with its pool), log, me: {t, c}, S: practice's own state, ... }
  var R = null, page = null;   // page: { el, wide, tv, draw } on the screen
  var look = { mid: '', side: 'queue', ph: 'players', q: '', pos: '', sort: 'slot', desc: 0, to: null, was: '', n: 40, cmp: [] };   // (to: the place the commissioner opened, was: who stood there then)
  function many(n, a, b) { return n + ' ' + (n === 1 ? a : b || a + 's'); }
  function lab(i) { return A.lab(R.v, i); }
  function tn(t) { return A.name(R.v, t); }
  function now() { return Date.now() + (R && R.skew || 0); }
  function cm() { return !!(R && R.me.c); }
  function clockT(ms) { var d = new Date(ms), o = { hour: 'numeric', minute: '2-digit' }; if (d.toDateString() !== new Date(now()).toDateString()) o.weekday = 'short'; if (now() - ms > 6 * 864e5) { o.month = 'short'; o.day = 'numeric'; } return U.tie(d.toLocaleString([], o)); }
  // a copy's file name says when it was made: that is what it means for the reader, not the name
  function backT(x) { return String(x).replace(/Restored from a backup \([^)]*?(\d{4}-\d\d-\d\d)T(\d\d)-(\d\d)-(\d\d)[^)]*\)/, function (_, d, h, m, sec) { return 'Put back to how it stood ' + clockT(Date.parse(d + 'T' + h + ':' + m + ':' + sec + 'Z')) + ' (a copy)'; }); }
  function spanT(a, b) { return clockT(a) === clockT(b) ? 'for a moment at ' + clockT(a) : 'from ' + clockT(a) + ' to ' + clockT(b); }
  function wideNow() { return window.matchMedia('(min-width: 861px)').matches; }

  // ------------------------------------------------------------------ what a new draft starts from: the site's own data
  // every player nobody has: next June's NHL draft class and the unowned prospects, with facts about them and nothing else
  // (countries by name everywhere: the class has "Sweden", the NHL's lists have "SWE", and a search for "sweden" found only the first)
  var LAND = { CAN: 'Canada', SWE: 'Sweden', RUS: 'Russia', FIN: 'Finland', CZE: 'Czechia', SVK: 'Slovakia', BLR: 'Belarus', CHE: 'Switzerland', LVA: 'Latvia', DEU: 'Germany', DNK: 'Denmark', NOR: 'Norway', KAZ: 'Kazakhstan', AUT: 'Austria', FRA: 'France', CHN: 'China', AUS: 'Australia', SVN: 'Slovenia',
    HUN: 'Hungary', GBR: 'Great Britain', ITA: 'Italy', MDA: 'Moldova', UKR: 'Ukraine', LTU: 'Lithuania', EST: 'Estonia', POL: 'Poland', JPN: 'Japan', KOR: 'South Korea', NLD: 'Netherlands', UZB: 'Uzbekistan', ZAF: 'South Africa' };
  function players() {
    var E = DP.E, out = [], seen = {}, V = DP.draftView(), season = function (r, back) {
      if (!r) return null; var l = [r[2], r[3], r[4], r[5]]; return l.every(function (x) { return typeof x === 'number'; }) ? { y: back ? DP.sy(-back) : '', lg: r[0], l: l } : null;
    };
    V.rows.forEach(function (x) {
      if (x.gm) return; if (x.p) seen[x.p.id] = 1;
      var b = x.b && x.b.last_season, s = x.s && x.s.gp ? { y: '', lg: x.lg || '', l: [x.s.gp, x.s.g, x.s.a, x.s.pts] } : b && b.gp && b.pts !== undefined ? { y: b.season || DP.sy(-1), lg: b.league || '', l: [b.gp, b.g, b.a, b.pts] } : undefined;
      out.push({ id: 'c:' + x.k, n: x.n, g: x.g, pos: x.pos, rk: x.rk || undefined, css: x.css ? '#' + x.css.rank + ' ' + ['', 'North American skater', 'international skater', 'North American goalie', 'international goalie'][x.css.cat] : undefined, dob: x.dob, ht: x.ht, wt: x.wt, nat: x.nat, team: x.team, lg: x.lg, s: s });
    });
    E.prospectPool().forEach(function (y) {
      var p = y.p; if (y.owned || seen[p.id]) return; seen[p.id] = 1;
      var a = E.seasonLines(p)[0], b = a ? null : E.seasonLines(p, 1)[0], l = a || b;
      out.push({ id: p.id, n: p.n, g: p.G || p.pos === 'G' ? 'G' : p.D || p.pos === 'D' ? 'D' : 'F', pos: p.pos, club: p.t, dr: p.dr || undefined, dob: p.dob, ht: p.ht ? Math.floor(p.ht / 12) + '\'' + p.ht % 12 + '"' : undefined, wt: p.wt, nat: LAND[p.nat] || p.nat, team: l ? l[1] : undefined, lg: l ? l[0] : undefined, s: a ? season(a) : b ? season(b, 1) : undefined });
    });
    return out;
  }
  function held() { var o = {}; DP.E.teams.forEach(function (t) { (DP.E.rosters[t] || []).forEach(function (p) { var k = A.nameKey(p.n); if (/^[a-z]{2,60}$/.test(k)) o[k] = t; }); }); return o; }
  function setupOf(set, id) {
    return { id: id, settings: Object.assign({ name: DP.draftDay.year() + ' prospect draft', year: DP.draftDay.year() }, set), teams: DP.E.teams.map(function (t) { return { t: t, name: U.teamName(t), abbr: U.teamAbbr(t), color: U.teamColor(t) }; }),
      order: DP.draftDay.board().o.map(function (x) { return { r: x.r, f: x.f, t: x.t }; }), pool: players(), held: held(), asof: String(DP.meta.built || '').slice(0, 10) };
  }

  // ------------------------------------------------------------------ practice: the same rules, on this device
  function practiceView() { var S = R.S; R.v = A.view(S, R.me.t); R.v.pool = S.pool; R.log = S.log; }
  // the storage a practice is kept in can go (Chromium lost all of it after a reload, December 2026): a mark in the tab's history and one
  // in its session say that there was one, so the page can say it's gone instead of starting over as if nothing had been
  function mark(x) { try { history.replaceState(Object.assign({}, history.state, { drp: x }), ''); } catch (e) { /* the page still works */ } try { if (x) sessionStorage.setItem('dp_drp', x); else sessionStorage.removeItem('dp_drp'); } catch (e) { /* storage off */ } }
  function lost() {
    var a = history.state && history.state.drp, b = 0; try { b = sessionStorage.getItem('dp_drp'); } catch (e) { /* storage off */ } a = +(a || b || 0); if (!a) return ''; mark(0);
    var ended = U.store.get('dr_ended', 0); if (ended === a) return ''; U.store.set('dr_ended', a);   // (said once: a busy browser can bring the tab's old history back with the next reload)
    return U.store.get(PK, null) ? 'The practice draft you had here was made with an earlier version of this page, and can\'t be opened any more. You can start a new one below.' :
      'Your practice draft can\'t be found any more: this browser has lost what it kept for this site. That happens when its data is cleared, in a private window, or when its storage fails. You can start a new one below.';
  }
  function endPractice() { if (R && R.me.t) door.me = R.me.t; if (R && R.S) U.store.set('dr_ended', R.S.created); mark(0); U.store.del(PK); close(); }
  function keep() { if (!U.store.set(PK, { t: R.me.t, S: R.S, at: Date.now() }) && !R.told) { R.told = 1; U.notKept(); } mark(R.S.created); }
  function startPractice(t, set) {
    var S = A.create(setupOf(Object.assign({ test: true, bots: true }, set), 'practice'), Date.now());
    A.apply(S, { at: Date.now(), by: { t: null, c: 1 }, a: { type: 'cm.start' } });
    U.store.del(PK); openPractice({ t: t, S: S, at: Date.now() }); keep();
  }
  function openPractice(x) {
    close(); R = { mode: 'practice', S: x.S, me: { t: x.t, c: true }, on: 1, mem: {}, seen: Date.now() };
    // the time this page was closed didn't count
    var gap = Date.now() - (x.at || Date.now()), T = R.S.turn; if (T && gap > 2000) { T.at += gap; if (T.ends) T.ends += gap; }
    practiceView(); mark(x.S.created);
  }
  function readPractice() { var x = U.store.get(PK, null); return x && x.S && x.S.fmt === A.FORMAT && Array.isArray(x.S.order) && DP.E.teams.indexOf(x.t) >= 0 && x.S.settings.year === DP.draftDay.year() ? x : null; }
  function others() { return R.S.teams.map(function (x) { return x.t; }).filter(function (t) { return t !== R.me.t; }); }
  function play() {   // the clock and the computer's teams, four times a second while the room is on the screen
    if (!R || R.mode !== 'practice' || !shown() || page.tv && page.follow) return; var S = R.S, at = Date.now();
    if (at - R.seen > 3000 && S.turn && !S.paused) { S.turn.at += at - R.seen; if (S.turn.ends) S.turn.ends += at - R.seen; }   // (a phone in a pocket)
    R.seen = at; var ch = A.tick(S, at); ch = A.botStep(S, at, others(), R.mem, function (t, a) { return A.apply(S, { at: at, by: { t: t, c: 0 }, a: a }).ok; }) || ch;
    if (ch) { practiceView(); keep(); changed(); }
  }
  setInterval(play, 250);
  // straight on to my next pick (or the end)
  function hurry() {
    var S = R.S, n = 0; if (S.paused) A.apply(S, { at: Date.now(), by: { t: null, c: 1 }, a: { type: 'cm.resume' } });
    while (S.status === 'live' && S.turn.t !== R.me.t && n++ < 600) { var p = A.botPick(S, Math.random()); if (!p || !A.apply(S, { at: Date.now(), by: { t: S.turn.t, c: 0 }, a: { type: 'pick', i: S.turn.i, pid: p.id } }).ok) break; }
    practiceView(); keep(); changed();
  }

  // ------------------------------------------------------------------ the line to a server
  function cleanUrl(u) { u = String(u || '').trim().replace(/[#?].*$/, '').replace(/\/+$/, '').replace(/\/api$/, ''); return !u ? '' : /^https?:\/\//i.test(u) ? u : (/^(localhost|127\.|\d+\.\d+\.\d+\.\d+)/.test(u) ? 'http://' : 'https://') + u; }
  function api(method, path, body, url, token) {
    var c = window.AbortController ? new AbortController() : null, t = setTimeout(function () { if (c) c.abort(); }, 15000), h = {}; if (token) h.Authorization = 'Bearer ' + token; if (body) h['Content-Type'] = 'application/json';
    return fetch(url + path, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined, signal: c ? c.signal : undefined, cache: 'no-store' }).then(function (r) {
      return r.text().then(function (x) { var j; try { j = A.fromServer(x); } catch (e) { j = null; } j = j && typeof j === 'object' ? j : { ok: false, odd: 1, err: 'That address answers, but it isn\'t a draft room' }; j.http = j.odd ? 0 : r.status; return j; });   // (odd: a hotel's sign-in page, or the address with the server behind it restarting. No answer from the draft)
    }).catch(function () { return { ok: false, http: 0, err: 'The server can\'t be reached. Check the address and your connection' }; }).then(function (j) { clearTimeout(t); return j; });
  }
  var call = function (method, path, body) { return R.call(method, path, body); };
  function rid() { var a = new Uint8Array(12); window.crypto.getRandomValues(a); return Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function connect(conn) { close(); R = { mode: 'server', conn: conn, call: function (method, path, body) { return api(method, path, body, conn.url, conn.token); }, me: conn.me, v: null, pool: null, log: [], key: '', on: 0, bad: 0, next: 0, heard: Date.now(), off: Date.now(), asked: Date.now(), said: 0, out: null, unsure: [], notes: [] }; U.store.set(CK, conn); listen(); }
  function close() { if (R && R.es) R.es.close(); R = null; look.to = null; look.mid = ''; }
  function signedOut(why, out) { if (why === 'Not signed in') why = 'This device isn\'t signed in to the draft any more. Sign in again below.';
    // (another tab has signed in anew while this one slept: it goes on with that, and doesn't throw it away)
    var c = U.store.get(CK, null), mine = R && R.mode === 'server' ? R.conn.token : ''; if (!out && mine && c && c.url && c.token && c.me && c.token !== mine) { connect(c); if (shown()) DP.render(); return; }
    close(); if (out || c) U.store.del(CK); door.why = why || '';   // (nothing there: the other tab signed out, and may be signing in this very moment)
    if (shown()) DP.render(); else U.toast(why || 'Signed out of the draft', 6000); }
  var last = function (r) { return r.log.length ? r.log[r.log.length - 1].s : 0; };
  function listen() {
    var r = R; if (r.es || r.busy) return; r.busy = 1;
    call('POST', '/api/ticket', {}).then(function (j) {
      r.busy = 0; if (R !== r) return; if (j.http === 401) return signedOut(j.err); if (!j.ok) return fail(r);
      var es = r.es = new EventSource(r.conn.url + '/api/events?ticket=' + encodeURIComponent(j.ticket) + '&seq=' + last(r)), mine = function () { return R === r && r.es === es; }; r.heard = Date.now();
      es.addEventListener('s', function (e) { if (!mine()) return; r.heard = Date.now(); r.bad = 0; var was = r.on; r.on = 1; var m; try { m = A.fromServer(e.data); } catch (x) { return; } take(r, m); if (!was) changed(); });
      es.addEventListener('hb', function () { if (mine()) r.heard = Date.now(); });
      es.onerror = function () { if (mine()) fail(r); };
    });
  }
  // is what is on the screen up to date? With a stream it is; where one is held back (some offices, some networks) the room asks every few seconds
  function fine(r) { return !!r.on || Date.now() - (r.got || 0) < 12000; }
  function lostAt(r) { return Math.max(r.off, r.got || 0); }
  function fail(r) { if (r.es) r.es.close(); r.es = null; if (r.on) { r.on = 0; r.off = Date.now(); changed(); } r.bad++; r.next = Date.now() + Math.min(15000, 700 * Math.pow(2, r.bad)); }
  // every second: a stream that has gone quiet is a dead one; without one the news is asked for
  setInterval(function () {
    if (!R || R.mode !== 'server') return; var r = R, t = Date.now();
    if (r.es && t - r.heard > 13000) fail(r); if (!r.es && t >= r.next) listen();
    if (!r.on && t - (r.asked || 0) > 3500) { r.asked = t; call('POST', '/api/since', { tag: r.v ? r.v.tag : '', seq: last(r) }).then(function (j) { if (R !== r) return; if (j.http === 401) return signedOut(j.err); if (j.view || j.same) r.got = Date.now(); if (j.view) take(r, j, t); }); }
    if (r.unsure.length && fine(r)) settle(r);
    if (r.again && t >= r.again && r.v) { r.again = 0; take(r, { view: r.v }); }
    var no = !fine(r) && t - lostAt(r) > 4000 ? 1 : 0, due = r.v ? (A.silent(r.v, now()) ? 'late' : '') + (lastBack() ? 'last' : '') : ''; if (no !== r.said || due !== r.due) { r.said = no; r.due = due; if (shown()) page.draw(); }   // (due: what the time alone changes on the page)
  }, 1000);
  // A draft without a clock is a week of short visits. What this device has seen (how far, and my queue then) is kept, so the next visit
  // starts with what happened in between: the picks, and who of my queue went. R.was: the last visit, until it has been compared
  var VK = 'dr_visit', visitAt = 0;
  function visitKey(v) { return [v.id, v.created, R.me.t || 'cm'].join('.'); }
  function picksAfter(n) { var v = R.v; return R.log.filter(function (e) { return e.s > n && e.k === 'pick' && !e.u && v.order[e.i] && v.order[e.i].p === e.p; }).map(function (e) { return e.i; }); }
  function visited() {
    var v = R && R.v; if (!v || R.mode !== 'server' || !shown() || page.tv || document.hidden) return; if (R.was === undefined) { R.was = U.store.get(VK, null); R.back = Date.now(); }
    if (last(R) < v.seq) return;   // (its history is still coming)
    var w = R.was, g = A.gone(v), old = w && w.k === visitKey(v);
    if (old && R.back - w.at > 12e4) {
      if (picksAfter(w.s).length) { R.since = { at: w.at, s: w.s }; R.went = (w.q || []).filter(function (id) { return g[id] !== undefined && v.order[g[id]].t !== R.me.t; }).concat(R.went || []).filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 5); }
      else if (Date.now() - R.back < 1e4) return;   // (just back: the news is still on its way)
    } else if (old && w.n && !R.since) { R.since = w.n; R.went = R.went && R.went.length ? R.went : w.w || []; }   // (reloaded before "OK")
    R.was = null; visitAt = Date.now(); U.store.set(VK, { k: visitKey(v), s: last(R), at: visitAt, q: v.my ? v.my.l : [], n: R.since || undefined, w: R.since ? R.went : undefined });
  }
  // messages of the others since History was last on this screen: a number on its tab (a team that asked for a trade was never noticed)
  var HK = 'dr_chat';
  function unread() { if (R.mode !== 'server') return 0; var w = U.store.get(HK, null), s = w && w.k === visitKey(R.v) ? w.s : 0; return R.log.filter(function (e) { return e.k === 'chat' && e.s > s && !(R.me.t ? e.t === R.me.t : cm() && !e.t); }).length; }
  function readIt() { if (!document.hidden && unread()) U.store.set(HK, { k: visitKey(R.v), s: last(R) }); }
  function newN(n) { return n ? ' <span class="drr-n">' + (n > 9 ? '9+' : n) + '<span class="sr-only"> new</span></span>' : ''; }
  function short1(n) { return n.replace(/^(\S)\S* (?=\S)/, '$1. '); }
  function sinceHtml() {
    var x = R.since, v = R.v; if (!x) return ''; var g = A.gone(v), L = picksAfter(x.s), Q = (R.went || []).filter(function (id) { return L.indexOf(g[id]) >= 0; }); if (!L.length) return '';
    return '<div class="callout drr-note" id="dr-since"><span><b>Since you were here, ' + clockT(x.at) + ': ' + many(L.length, 'pick') + '.</b> ' + esc(L.slice(-4).map(function (i) { return lab(i) + ' ' + short1(v.order[i].n) + (v.order[i].t === R.me.t ? ' (yours)' : ''); }).join(', ')) + (L.length > 4 ? '; the ones before are under History' : '') + '.' + (Q.length ? ' <b>From your queue:</b> ' + esc(Q.map(function (id) { return short1(v.order[g[id]].n) + ' to ' + tn(v.order[g[id]].t); }).join(', ')) + '.' : '') + '</span>' + b('seen', 'OK', 'sm') + '</div>';
  }
  setInterval(function () { if (!R || !R.v || Date.now() - visitAt < 3e4) return; var x = R.since; visited(); if (R.since !== x) page.draw(); }, 5000);
  document.addEventListener('visibilitychange', function () { if (document.hidden) { if (R && R.v && R.was === null && shown()) U.store.set(VK, Object.assign({}, U.store.get(VK, {}), { at: Date.now() })); } else if (R && R.mode === 'server' && R.was === null) { R.was = undefined; visitAt = 0; visited(); } });
  function wake() { if (R && R.mode === 'server' && !document.hidden) { R.next = 0; if (R.es && Date.now() - R.heard > 7000) fail(R); if (!R.es) listen(); } }
  document.addEventListener('visibilitychange', wake); window.addEventListener('online', wake);
  // news: the draft as it is now, and the lines of its history since. False: it is from before the draft was put back from a backup, or started over,
  // and comes after the news of that (an answer that was long on its way): it brought the old board back, until somebody's next move.
  // (now: when the server made it. Made later and yet with a lower version: the server's folder was put back to an older one, and the page goes with it)
  // asked: when this page asked for it. Asked for since it took over what it shows, it is the newer one whatever the two clocks say (the draft's folder put on
  // another computer, whose clock is behind: every copy from there looked late, and the old board stood until that clock had caught up)
  function take(r, j, asked) {
    var v = j.view, c = r.v; if (!v || v.room !== A.ROOM || !Array.isArray(v.order) || !Array.isArray(v.teams)) return;
    var k = [v.id, v.created, v.rid || 0].join('.'), L = Array.isArray(j.log) ? j.log : [], less = !!c && v.v < c.v, late = !!c && v.now <= c.now && !(asked && asked >= (r.took || 0));
    if (less && late) standing(r);
    if (k !== r.key && less && late) return false;
    if (k !== r.key || less && !late) { r.key = k; r.nth = (r.nth || 0) + 1; r.log = []; r.pv = 0; look.to = null; } else if (c && (v.v < c.v || (v.v === c.v && (v.my && c.my && v.my.n < c.my.n || (v.cn || 0) < (c.cn || 0))))) v = c;
    if (v !== c) { r.skew = v.now - Date.now(); r.v = v; r.took = Date.now(); v.pool = r.pool || {}; if (v.me) r.me = r.conn.me = v.me; DP.draftBell.load(); }
    var gap = L.length && L[0].s > last(r) + 1; if (!gap) L.forEach(function (e) { if (e.s > last(r)) { r.log.push(e); A.markUndone(r.log, e); } });
    if (gap || j.more || last(r) < v.seq) setTimeout(function () { if (R === r && last(r) < r.v.seq) lines(r); }, gap || j.more ? 0 : 700);
    if (r.pv !== v.pv && !r.pooling) { r.pooling = 1; call('GET', '/api/pool').then(function (p) { r.pooling = 0; if (R !== r) return; if (!p.pool) return more(r); r.pool = p.pool; r.pv = p.pv; r.v.pool = p.pool; changed(); if (r.pv !== r.v.pv) take(r, { view: r.v }); }); }
    changed();
  }
  // late, or so it looks: how does it stand now? Once at a time
  function standing(r) {
    if (r.looking || r.mode === 'practice') return; r.looking = 1; var t = Date.now();
    call('POST', '/api/since', { tag: '', seq: last(r) }).then(function (j) { r.looking = 0; if (R === r && j.view) { r.got = Date.now(); take(r, j, t); } });
  }
  // (the list of players or the history didn't come: asked for again. Until the next pick, which can be a day, the room stood there without them. Lines from before a backup was put back, or a try-out started over, aren't this history's)
  function more(r) { r.again = Date.now() + 3000; }
  function lines(r) { if (r.lining) return; r.lining = 1; var k = r.nth; call('GET', '/api/log?after=' + last(r)).then(function (j) { r.lining = 0; if (R !== r) return; if (k !== r.nth) return last(r) < r.v.seq ? lines(r) : 0; if (!Array.isArray(j.log)) return more(r); j.log.forEach(function (e) { if (e.s > last(r)) { r.log.push(e); A.markUndone(r.log, e); } }); if (j.more) lines(r); else if (last(r) < r.v.seq) more(r); changed(); }); }

  // ------------------------------------------------------------------ a move. What went wrong is said here; answers true when it counted
  // A pick on its way is said on the page until the server has it: it stands on the board only then. A move that got no answer is asked
  // about by its number once the server is back (POST /api/moved: one that never came is crossed out there, so it can't arrive late)
  function words(a) {
    var i = a.i, who1 = a.name || a.pid && ((R.v.pool[a.pid] || {}).n) || '';
    return /pick$/.test(a.type) ? who1 + ' at ' + lab(i) : a.type === 'chat' ? 'your message' : a.type === 'queue' ? 'the change of your queue' : a.type === 'skip' ? 'letting others go first' : a.type === 'offer' || a.type === 'offer.counter' ? 'your offer to ' + tn(a.to) : /^offer/.test(a.type) ? 'your answer to the offer' : a.type === 'cm.offer' ? 'your answer to the trade' : /undo$/.test(a.type) ? 'taking it back' : 'your change';
  }
  function big(a) { return a.type === 'pick' || a.type === 'cm.pick'; }
  function cap1(x) { return x.charAt(0).toUpperCase() + x.slice(1); }
  function wayHtml() {
    var o = R.out, u = R.unsure, on = function (a) { return R.v.order[a.i] && R.v.order[a.i].p; }, h = '';
    if (o && !on(o.a)) h += '<div class="callout drr-note" id="dr-way">' + ui.icon('clock') + '<span><b>Sending: ' + esc(o.w) + '.</b> ' + (Date.now() - o.at > 6000 ? 'The connection is weak, the room keeps trying. ' : '') + 'It counts once it is on the board.</span></div>';
    if (u.length) h += '<div class="callout warn drr-note" id="dr-way">' + ui.icon('alert') + '<span><b>No answer yet: ' + esc(u.map(function (x) { return x.w; }).join(', ')) + '.</b> The room asks the server whether it counted as soon as it can, and says so here.</span></div>';
    return h + R.notes.map(function (x, i) { return '<div class="callout ' + (x[1] ? '' : 'warn ') + 'drr-note"><span>' + esc(x[0]) + '</span>' + b('note:' + i, 'OK', 'sm') + '</div>'; }).join('');
  }
  function settle(r) {
    var x = r.unsure[0]; if (!x || r.settling) return; r.settling = 1;
    call('POST', '/api/moved', { mid: x.mid }).then(function (j) {
      r.settling = 0; if (R !== r || j.http === 0) return; if (j.http === 401) return signedOut(j.err); r.unsure.shift(); var W = cap1(x.w);
      r.notes = r.notes.concat([!j.ok ? [W + ': no answer. Look at the board before you do it again.', 0] : !j.known ? [W + ': it never reached the draft, so it didn\'t count.' + (big(x.a) ? ' Pick again.' : ''), 0] : j.done ? [W + ': it did get through, and it counts.', 1] : [W + ': it didn\'t count. ' + j.err, 0]]).slice(-4);
      U.toast(r.notes[r.notes.length - 1][0], 7000); changed();
    });
  }
  // the queue's own go one after the other: an "on" that was lost and sent again came in after the "off" pressed since, and the queue picked by itself
  function send(a) {
    if (a.type !== 'queue' || R.mode === 'practice') return send1(a); var r = R, go = function () { return R === r ? send1(a) : false; };
    return r.qs = (r.qs || Promise.resolve()).then(go, go);
  }
  function send1(a) {
    if (R.mode === 'practice') {
      var c = /^cm\./.test(a.type), x = A.apply(R.S, { at: Date.now(), by: { t: c ? null : R.me.t, c: c ? 1 : 0 }, a: a });
      if (x.ok) { practiceView(); keep(); } else U.toast(x.err, 6000); changed(); return Promise.resolve(x.ok);
    }
    var r = R, mid = rid(), n = 0, go = function () {
      return r.call('POST', '/api/act', { a: a, mid: mid }).then(function (j) {
        if (j.http === 0 && R === r && n++ < 3) return new Promise(function (done) { setTimeout(done, 1000 * n); }).then(function () { return R === r ? go() : j; });   // (the same move under the same number: it can't count twice; and never under another sign-in: who signed out meanwhile and in as another team had it made for that one)
        return j;
      });
    };
    var w = words(a), slow = 0; if (big(a)) { r.out = { a: a, w: w, at: Date.now() }; slow = setInterval(function () { if (R === r && shown()) page.draw(); }, 3000); changed(); }
    return go().then(function (j) {
      clearInterval(slow); if (big(a)) r.out = null; if (R !== r) return false; if (j.http === 401) { signedOut(j.err); return false; }
      if (j.http === 0) { r.unsure.push({ mid: mid, a: a, w: w }); U.toast(cap1(w) + ': no answer from the draft yet. This page says whether it counted as soon as it knows', 7000); changed(); return false; }
      r.got = Date.now(); if (j.view && take(r, j) === false) { r.unsure.push({ mid: mid, a: a, w: w }); changed(); return false; }   // (what became of the move is the server's to say)
      if (!j.ok) { U.toast(j.err || 'The server had a problem. Look at the board before you try again', 7000); changed(); } return !!j.ok;
    });
  }

  // ------------------------------------------------------------------ my turn? Told on every page of the site, and in the tab's title
  var told = '';
  // somebody in my queue whom another team took: said once, and kept under the queue (it just got shorter, and nobody saw why)
  function lostQ() {
    var v = R.v, my = v.my, was = R.q0; R.q0 = my ? my.l.slice() : null; if (!my || !was || R.qk !== v.created + my.t) { R.qk = my ? v.created + my.t : ''; R.went = []; return; }
    var g = A.gone(v), L = was.filter(function (id) { return my.l.indexOf(id) < 0 && g[id] !== undefined && v.order[g[id]].t !== my.t; }); if (!L.length) return;
    R.went = L.concat(R.went).slice(0, 5); if (shown() && !U.qs('#modal-bg.open')) U.toast(L.map(wentTxt).join('. '), 6000);   // (never over the buttons of a question: it stands under the queue)
  }
  function wentTxt(id) { var i = A.gone(R.v)[id]; return i === undefined ? '' : R.v.order[i].n + ' from your queue went to ' + tn(R.v.order[i].t) + ' at ' + lab(i); }
  function changed() {
    if (R && R.v) { lostQ(); visited(); offersNew(); } if (asked) askedNow(); if (going) goingNow();
    // "Undo" goes with the pick after it: another team has picked, so it can't be taken back by the team any more
    if (R && R.und && R.mode === 'server' && (!R.v.last || R.v.last.s !== R.und.s)) { var o = U.qs('#toast'); if (o && o.textContent === R.und.x) o.style.display = 'none'; R.und = null; }
    var v = R && R.v, T = v && v.status === 'live' && v.turn, mine = T && R.me.t && T.t === R.me.t && !v.paused, k = mine ? v.created + '.' + T.i + '.' + T.at : '';
    if (look.to !== null && v && (v.status !== 'live' || !v.order[look.to] || (v.order[look.to].p || '') !== look.was)) look.to = null;
    if (k) DP.draftBell.ring(k);
    if (k && k !== told) { if (shown()) U.say('You\'re on the clock: pick ' + lab(T.i)); else if (R.mode === 'server') U.toastLink('You\'re on the clock in the draft: pick ' + lab(T.i), 'To the draft room', '#/draft-room'); }
    told = k; if (page && page.el.isConnected) { var t = document.title.replace(/^● Your pick · /, ''); if (mine) t = '● Your pick · ' + t; if (document.title !== t) document.title = t; page.draw(); }
  }
  function shown() { return !!(page && page.el.isConnected); }
  // (a tab that is on another page of the site lets go of what it has: it came back with its old board and wrote it over the newer one)
  window.addEventListener('storage', function (e) { if (!R || R.mode !== 'practice' || !e.key || !/_?dr_practice$/.test(e.key)) return; if (!shown()) close(); else { var x = readPractice(); if (x && (x.S.v !== R.S.v || x.S.created !== R.S.created)) { R.S = x.S; R.me.t = x.t; practiceView(); changed(); } else if (!x && page.follow) DP.render(); } });

  // ------------------------------------------------------------------ facts about a player
  var MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' '), G1 = { F: 'Forward', D: 'Defense', G: 'Goalie' };
  function born(p) { var m = /^(\d{4})-(\d\d)/.exec(p.dob || ''); return m ? MON[+m[2] - 1] + ' ' + m[1] : ''; }
  function from(p) { return p.team ? p.team + (p.lg && p.team.indexOf('(' + p.lg + ')') < 0 ? ' (' + p.lg + ')' : '') : p.lg || ''; }
  function slotTxt(p) { return p.rk ? 'projected' : p.dr ? 'in ' + p.dr[0] : 'undrafted'; }
  function pc(x) { return x < 1 && x > 0 ? x.toFixed(3).replace(/^0/, '') : x.toFixed(3); }
  function statTxt(p) { var l = p.s && p.s.l; return !l ? '' : p.g === 'G' ? l[0] + ' GP, ' + l[1] + ' W, ' + l[2].toFixed(2) + ' GAA, ' + pc(l[3]) : l[0] + ' GP, ' + l[1] + ' G, ' + l[2] + ' A, ' + l[3] + ' P'; }
  function siteP(p) { return DP.E.byId[p.id] || null; }
  function pos(p) { return '<span class="drr-pos drr-' + p.g + '" title="' + G1[p.g] + '">' + p.g + '</span>'; }
  function pName(p) { return '<button type="button" class="linkbtn drr-nm" data-dr="who:' + esc(p.id) + '">' + esc(p.n) + '</button>'; }
  function posName(p) { return '<span class="drr-one">' + pos(p) + ' ' + pName(p) + '</span>'; }
  // the place a "Pick" button is for now: one the commissioner opened, mine on the clock, or one of mine that was skipped
  function place() {
    var v = R.v; if (v.status !== 'live') return -1; if (look.to !== null) return look.to; if (!R.me.t || v.paused) return -1;
    var M = A.mine(v, R.me.t); return M.on >= 0 ? M.on : M.late.length ? M.late[0] : -1;
  }
  function inQ(id) { return !!(R.v.my && R.v.my.l.indexOf(id) >= 0); }
  function pickBtn(p, to, main) { return to < 0 ? '' : '<button type="button" class="btn sm' + (main ? ' primary' : '') + ' drr-go" data-dr="pick:' + esc(p.id) + '" aria-label="' + esc('Pick ' + p.n + ' at ' + lab(to)) + '">Pick</button>'; }
  function starBtn(p) { var on = inQ(p.id); return R.v.my ? '<button type="button" class="btn sm ghost drr-star" data-dr="star:' + esc(p.id) + '" aria-pressed="' + on + '" aria-label="' + esc((on ? 'In your queue: ' : 'Add to your queue: ') + p.n) + '" title="' + (on ? 'In your queue' : 'Add to your queue') + '">' + (on ? '★' : '☆') + '</button>' : ''; }

  function cmpBtn(p) { var on = look.cmp.indexOf(p.id) >= 0; return '<button type="button" class="btn sm ghost drr-cb" data-dr="cmp:' + esc(p.id) + '" aria-label="' + esc((on ? 'Being compared: ' : 'Compare with others: ') + p.n) + '" title="Compare">' + ui.icon('compare') + '</button>'; }

  // ------------------------------------------------------------------ the bar at the top: who is on the clock, and what about me
  function dur(ms) { var s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h >= 48 ? Math.round(h / 24) + ' days' : h ? h + ' h ' + m + ' min' : m >= 10 ? m + ' min' : m + ':' + ('0' + s % 60).slice(-2); }
  function clockTxt() {
    var v = R && R.v, T = v && v.turn; if (!T) return ''; if (v.paused) return T.left !== undefined ? dur(T.left) + ' left' : '';
    if (T.ends) return dur(T.ends - now()) + ' left'; var t = now() - T.at; if (T.up) return 'time is up'; return t < 60000 ? '' : 'for ' + (t < 36e5 ? Math.floor(t / 60000) + ' min' : dur(t));
  }
  setInterval(function () { if (!shown() || document.hidden) return; U.qsa('[data-drclk]').forEach(function (x) { var t = clockTxt(); if (x.textContent !== t) x.textContent = t; x.classList.toggle('bad', !!(R && R.v && R.v.turn && (R.v.turn.up || R.v.turn.ends && R.v.turn.ends - now() < 15000))); }); }, 500);
  var clk = function () { return '<span class="num drr-clk" data-drclk>' + clockTxt() + '</span>'; };
  function b(act, label, cls) { return '<button type="button" class="btn ' + (cls || '') + '" data-dr="' + esc(act) + '">' + label + '</button>'; }
  // the last pick of a draft that is over by itself: its team can take it back for ten minutes. {t, i, till}, or null
  function lastBack() {
    var v = R.v, u = v.last; if (v.status !== 'done' || !u || u.k !== 'pick' || u.cm || !v.settings.takeBack || R.mode !== 'server' || R.log.some(function (e) { return e.k === 'end' && e.cm && !e.u && e.s > u.s; })) return null;
    var till = A.backUntil(v, u); return now() < till ? { t: u.t, i: u.i, till: till } : null;
  }
  // my own pick, while nobody has picked after it: the message with "Undo" is gone after a few seconds, the right to take it back isn't
  function myBack() {
    var v = R.v, u = v.last, z = lastBack(); return u && u.k === 'pick' && R.me.t && u.t === R.me.t && !u.cm && v.settings.takeBack && !v.paused && !page.tv && (v.status === 'live' || z) ? b('mineback', 'Take ' + lab(u.i) + ' back', 'sm ghost') + (z ? '<span class="drr-me">until ' + clockT(z.till) + '</span>' : '') : '';
  }
  function brief(n) { return page.wide || n.length < 17 ? n : n.replace(/^(\S)\S+ /, '$1. '); }   // (both buttons on one line of a phone)
  function topHtml() {
    var v = R.v, me = page.tv ? null : R.me.t, M = me ? A.mine(v, me) : null, T = v.turn, sub = '', acts = '', big, team = null, mine = false, prac = R.mode === 'practice';
    if (v.status === 'setup') { big = 'The draft hasn\'t started'; sub = cm() ? 'Check the order on the board, then start it.' : 'The commissioner starts it. Until then: look around' + (R.me.t ? ', and put players in your queue with ☆.' : '.'); acts = cm() ? b('start', 'Start the draft', 'primary') : ''; }
    else if (v.status === 'done') {
      big = 'The draft is over'; sub = M && M.made.length ? 'You took ' + esc(M.made.map(function (i) { return v.order[i].n; }).join(', ')) + '.' : '';
      var z = lastBack(), no = v.order.filter(function (x) { return !x.p; }).length; if (!sub || no) sub += (sub ? ' ' : '') + (no ? many(no, 'pick was', 'picks were') + ' not made.' : 'All picks are on the board.');   // (one that was ended early said that they were all there)
      if (z && (z.t !== me || page.tv)) sub += ' ' + esc(tn(z.t)) + ' can take ' + lab(z.i) + ' back until ' + clockT(z.till) + '.'; acts = b('results', ui.icon('download') + 'Results', 'sm') + (prac ? b('again', 'Practice again', 'sm primary') : myBack());
    } else if (look.to !== null) { team = v.order[look.to].t; big = 'Pick ' + lab(look.to) + ' for ' + esc(tn(team)); sub = 'Press Pick beside the player this team takes.'; acts = b('back', 'Never mind', 'sm'); mine = true; }
    else {
      team = T.t; mine = team === me && !v.paused; var x = v.order[T.i];
      big = mine ? 'You\'re on the clock' : esc(tn(team)); sub = (team === me ? 'Pick <b>' : 'On the clock with pick <b>') + lab(T.i) + '</b>' + (x.t !== x.f ? ' <span class="muted">(from ' + esc(tn(x.f)) + ')</span>' : '') + (x.x === 1 ? ' <span class="muted">(open from earlier)</span>' : '') + clk() + (mine && (page.wide || !(v.my && v.my.l.length)) ? '. Press <b>Pick</b> beside a player' : '');   // (a phone with a queue: the button is right below)
      if (team === me && v.paused) { big = 'You\'re on the clock'; acts = '<span class="drr-me">You pick when it goes on.</span>'; }   // (it said "8 picks until yours", the one after this)
      else if (!mine && M) {
        var nx = M.next[0], w = nx === undefined ? 0 : A.until(v, nx);
        acts = '<span class="drr-me">' + (M.late.length ? '<b>' + lab(M.late[0]) + ' is still yours to make.</b> Pick whenever you like.' : nx === undefined ? 'You have no more picks.' : w === 1 ? '<b>You\'re next</b>, at ' + lab(nx) : '<b>' + many(w, 'pick') + '</b> until yours, ' + lab(nx)) + '</span>';
        if (prac && !M.late.length && !v.paused) acts += b('hurry', nx === undefined ? 'Finish the draft' : 'Skip to my pick', 'sm'); if (!prac) acts += myBack();
      } else if (!mine && cm()) acts = b('for:' + T.i, 'Enter this pick', 'sm');
      if (mine && v.order.some(function (y, i) { return i > T.i && !y.p && !y.x; })) acts = b('later', 'Let others go first', 'sm ghost');
      if (mine && v.my && v.pool[v.my.l[0]]) acts = b('pick:' + v.my.l[0], 'Pick ' + esc(brief(v.pool[v.my.l[0]].n)), 'primary') + acts;   // (the first of the queue: one press away; the players come after the draft, on a slow line a while after)
    }
    return '<div class="drr-now' + (mine ? ' mine' : '') + '">' + (team ? U.teamBadge(team, 'lg') : ui.icon(v.status === 'done' ? 'trophy' : 'draft')) + '<div class="drr-what"><p class="drr-big">' + big + '</p><p class="drr-sub">' + sub + '</p></div>' + (acts ? '<div class="drr-acts">' + acts + '</div>' : '') + '</div>';
  }
  // what everybody has to know about the draft itself, under the top line: away (the server was down): since when, and that it cost nobody anything. With a clock the draft is paused, without one it just goes on
  function stateHtml() {
    var v = R.v, me = page.tv ? null : R.me.t, T = v.turn, h = '';
    if (v.status === 'live' && v.paused) h += '<div class="callout warn drr-note">' + ui.icon('clock') + '<span>' + (v.paused.back ? '<b>The room was away ' + spanT(v.paused.at, v.paused.back) + '.</b> Nobody lost a turn: the clock stood still' + (T && T.left !== undefined ? ', ' + dur(T.left) + ' left for ' + (T.t === me ? 'you' : esc(tn(T.t))) : '') + '. ' + (cm() ? 'Let it go on when everybody is back.' : 'The commissioner lets it go on.') : '<b>Paused.</b> ' + esc(v.paused.why ? backT(v.paused.why) + (!/^Restored/.test(v.paused.why) ? '' : cm() ? '. Tell the league which pick was the last one, then let it go on.' : '. Check your picks and your queue.') : (cm() ? 'Nobody can pick until you let it go on.' : 'The commissioner lets it go on.'))) + '</span>' + (cm() ? b('resume', 'Go on', 'sm primary') : '') + '</div>';
    if (v.status === 'live' && v.away && !v.paused) h += '<div class="callout drr-note">' + ui.icon('clock') + '<span><b>The room was away ' + spanT(v.away.from, v.away.to) + '.</b> Nobody lost a turn' + (T ? ': ' + (T.t === me ? 'it is still yours' : esc(tn(T.t)) + ' is still up') : '') + '.</span></div>';
    // to the commissioner: a team that hasn't picked for a day (settings.tell), whether or not they have alerts
    if (cm() && !page.tv && T && R.mode === 'server' && look.to === null && T.t !== me && A.silent(v, now())) h += '<div class="callout drr-note drr-late" id="dr-late">' + ui.icon('clock') + '<span><b>' + esc(tn(T.t)) + ' has been up since ' + clockT(A.since(v)) + ':</b> pick for them, or ' + (v.order[T.i].x === 1 ? 'give ' + lab(T.i) + ' up' : 'skip') + '.</span>' + (me ? b('for:' + T.i, 'Enter this pick', 'sm') : '') + (v.order[T.i].x === 1 ? b('cell:' + T.i, 'This pick', 'sm') : b('skip', 'Skip them', 'sm')) + '</div>';
    if (R.mode === 'server' && !fine(R) && Date.now() - lostAt(R) > 4000) h += '<div class="callout warn drr-note">' + ui.icon('alert') + '<span><b>No connection to the draft</b> since ' + clockT(lostAt(R)) + '. Trying again; what you see may be old.</span></div>';
    if (R.mode === 'server' && !page.tv) h += wayHtml();
    if (v.disk) h += '<div class="callout warn drr-note">' + ui.icon('alert') + '<span>The server can\'t save at the moment, so no pick counts. Tell the commissioner.</span></div>';
    return h;
  }
  // the picks around this one
  function nextHtml() {
    var v = R.v, me = page.tv ? null : R.me.t, at = v.turn ? v.turn.i : v.status === 'setup' ? 0 : v.order.length, max = !page.wide || page.tv || window.innerWidth < 1500 ? 9 : 11, L = [], k = at - 1, h = '';
    while (page.wide && k >= 0 && L.length < 2) { if (v.order[k].p) L.unshift(k); k--; }
    for (k = at; k < v.order.length && L.length < max; k++) if (k === at || !v.order[k].p && !v.order[k].x) L.push(k);
    if (v.status === 'done') return '';
    L.forEach(function (i) { var x = v.order[i], on = i === at && v.status === 'live'; h += '<li class="' + (on ? 'now' : x.p ? 'was' : '') + (x.t === me ? ' me' : '') + '"' + (on ? ' aria-current="step"' : '') + '><span class="num">' + lab(i) + '</span>' + U.teamBadge(x.t, 'sm') + '<span class="drr-nt">' + (x.p ? esc(x.n) : x.t === me ? 'You' : esc(tn(x.t))) + '</span></li>'; });
    return '<ol class="drr-next" aria-label="The next picks">' + h + '</ol>';
  }

  // ------------------------------------------------------------------ the players
  var SORT = {
    slot: ['NHL draft', 0, null], n: ['Player', 0, function (p) { return p.n; }], dob: ['Born', 1, function (p) { return p.dob || ''; }], club: ['NHL club', 0, function (p) { return p.club || '~'; }], team: ['Plays for', 0, function (p) { return from(p) || '~'; }],
    s0: ['GP', 1, st(0)], s1: ['G', 1, st(1)], s2: ['A', 1, st(2)], s3: ['P', 1, st(3)], pg: ['P/GP', 1, function (p) { return p.s && p.s.l[0] && p.g !== 'G' ? p.s.l[3] / p.s.l[0] : -1; }]
  }, GN = { s1: 'W', s2: 'GAA', s3: 'SV%' };
  function st(i) { return function (p) { return p.s && (i === 0 || (p.g === 'G') === (look.pos === 'G')) ? p.s.l[i] : -1; }; }
  function sortName(k) { return look.pos === 'G' && GN[k] || SORT[k][0]; }
  function typedName() { return look.q.replace(/\s+/g, ' ').replace(/[\u2018\u2019\u02BC]/g, '\'').trim(); }   // (a phone types a curly apostrophe: it went into the file for Fantrax like that)
  function typedWords() { return A.nameKey(look.q) ? look.q.trim().split(/\s+/).map(A.nameKey).filter(Boolean) : []; }
  function rows(all) {
    var L = A.left(R.v), w = typedWords(), f = SORT[look.sort][2];
    if (look.pos && !all) L = L.filter(function (p) { return p.g === look.pos; });
    if (w.length) L = L.filter(function (p) { var k = A.nameKey(p.n + ' ' + (p.team || '') + ' ' + (p.lg || '') + ' ' + (p.club || '') + ' ' + (p.nat || '')); return w.every(function (y) { return k.indexOf(y) >= 0; }); });
    if (f) { var d = look.desc ? -1 : 1; L = L.map(function (p, i) { return [f(p), i, p]; }).sort(function (a, b) { var e = a[0] === -1 || a[0] === '', g = b[0] === -1 || b[0] === ''; return e - g || (a[0] < b[0] ? -d : a[0] > b[0] ? d : 0) || a[1] - b[1]; }).map(function (x) { return x[2]; }); }
    else if (look.desc) L.reverse();
    return L;
  }
  function listHtml() {
    var v = R.v, L, to = place(), h, n = page.wide ? 400 : look.n, shownL;
    if (!R.v.pool || !Object.keys(R.v.pool).length) return '<p class="muted drr-pad">Getting the players…</p>';
    L = rows(); shownL = L.slice(0, n);
    var cell = function (p, i) { return '<td class="num drr-s">' + (p.s ? i === 0 || p.g !== 'G' ? p.s.l[i] : look.pos === 'G' ? i === 1 ? p.s.l[1] : i === 2 ? p.s.l[2].toFixed(2) : pc(p.s.l[3]) : '' : '') + '</td>'; };
    if (!shownL.length) h = '';
    else if (page.wide) {
      var th = function (k, cls) { return '<th scope="col" class="' + (cls || '') + '" aria-sort="' + (look.sort === k ? look.desc ? 'descending' : 'ascending' : 'none') + '"><button type="button" data-dr="sort:' + k + '">' + sortName(k) + (look.sort === k ? look.desc ? ' ▼' : ' ▲' : '') + '</button></th>'; };
      h = '<table class="drr-t"><thead><tr>' + th('slot', 'num') + th('n') + th('dob') + th('club') + th('team') + th('s0', 'num') + th('s1', 'num') + th('s2', 'num') + th('s3', 'num') + '<th scope="col"><span class="sr-only">Queue and pick</span></th></tr></thead><tbody>' + shownL.map(function (p) {
        return '<tr' + (inQ(p.id) ? ' class="inq"' : '') + '><td class="num drr-slot"><b>' + (p.rk || (p.dr ? p.dr[2] : '–')) + '</b><span>' + slotTxt(p) + '</span></td><td class="drr-pl">' + posName(p) + '<span class="drr-bio">' + (p.club ? '<span class="drr-cl">' + esc(p.club) + ' · </span>' : '') + esc([p.ht, p.wt ? p.wt + ' lb' : '', p.nat].filter(Boolean).join(' · ')) + '</span></td><td>' + born(p) + '</td><td>' + esc(p.club || '') + '</td><td class="drr-tm">' + esc(from(p)) + (p.s && p.s.y ? ' <span class="faint">' + esc(p.s.y) + '</span>' : '') + '</td>' +
          (p.g === 'G' && p.s && look.pos !== 'G' ? cell(p, 0) + '<td class="num drr-s" colspan="3">' + p.s.l[1] + ' W · ' + p.s.l[2].toFixed(2) + ' · ' + pc(p.s.l[3]) + '</td>' : cell(p, 0) + cell(p, 1) + cell(p, 2) + cell(p, 3)) + '<td class="drr-do">' + cmpBtn(p) + starBtn(p) + pickBtn(p, to) + '</td></tr>';
      }).join('') + '</tbody></table>';
    } else h = '<ul class="drr-l">' + shownL.map(function (p) {
      return '<li' + (inQ(p.id) ? ' class="inq"' : '') + '><div class="drr-slot num"><b>' + (p.rk || (p.dr ? p.dr[2] : '–')) + '</b><span>' + slotTxt(p) + '</span></div><div class="drr-pl"><div>' + posName(p) + (p.club ? ' <span class="small muted">' + esc(p.club) + '</span>' : '') + '</div><div class="drr-bio">' + esc([born(p), from(p)].filter(Boolean).join(' · ')) + '</div>' + (p.s ? '<div class="drr-bio">' + (p.s.y ? esc(p.s.y) + ': ' : '') + statTxt(p) + '</div>' : '') + '</div><div class="drr-do">' + starBtn(p) + pickBtn(p, to) + '</div></li>';
    }).join('') + '</ul>';
    if (L.length > n) h += '<div class="tbl-more">' + b('more', 'Show more (' + (L.length - n) + ' left)', 'sm') + '</div>';
    // somebody who isn't on the list: any name can be picked
    var typed = typedName(), k = A.nameKey(typed), g = A.gone(v), went = k.length > 2 ? Object.keys(g).filter(function (id) { return A.nameKey(v.order[g[id]].n).indexOf(k) >= 0; }) : [];
    if (went.length) h += '<p class="small muted drr-pad">' + went.slice(0, 5).map(function (id) { return esc(v.order[g[id]].n) + ' went at ' + lab(g[id]) + ' to ' + esc(tn(v.order[g[id]].t)); }).join('. ') + '.</p>';
    if (!L.length) h += '<div class="drr-pad">' + nobody(typed, k, to, went) + '</div>';
    return h + (shownL.length ? '<p class="small muted drr-pad">NHL draft: the pick a player was taken with, and for next June\'s class ("projected") the place in Tankathon\'s ranking. Stats are this season\'s unless a year stands beside them' + (v.asof ? '; the list is from ' + esc(U.date(new Date(v.asof + 'T12:00:00Z'))) : '') + '.</p>' : '');
  }

  // Nobody on the list by what was typed. Why is said first: under another position than the one that is pressed, or on a team already (it
  // offered both as somebody new, and "mckenna" alone was then a pick). Somebody new needs a first and a last name
  function nobody(typed, k, to, went) {
    var w = typedWords(), other = look.q && look.pos ? rows(1) : [], taken = went.map(function (id) { return A.nameKey(R.v.order[A.gone(R.v)[id]].n); }), is = function (n) { return A.nameKey(n) === k; }, all = [], L = [], h, said;
    if (other.length) return '<p>Not under ' + G1[look.pos] + ', but on the list: ' + other.slice(0, 3).map(function (p) { return '<b>' + esc(p.n) + '</b>, ' + G1[p.g]; }).join('; ') + (other.length > 3 ? ' and ' + (other.length - 3) + ' more' : '') + '.</p><div class="controls">' + b('pos:', 'Show all positions', 'sm primary') + '</div>';
    if (k.length > 2) {
      all = owned(function (n) { return w.every(function (y) { return n.indexOf(y) >= 0; }); }).filter(function (x) { return taken.indexOf(A.nameKey(x.n)) < 0; });
      if (taken.indexOf(k) < 0 && !all.some(function (x) { return is(x.n); })) L = A.left(R.v).filter(function (p) { return alike(p.n, w); });
      if (!all.length && w.length > 1 && taken.indexOf(k) < 0) all = owned(function (n, full) { return n[0] === w[0][0] && alike(full, w); });
    }
    h = (all.length ? '<p>' + all.slice(0, 5).map(function (x) { return '<b>' + esc(x.n) + '</b> is on ' + esc(tn(x.t)) + ' already'; }).join('. ') + (all.length > 5 ? '. And ' + many(all.length - 5, 'more', 'more') : '') + '.</p>' : '') + (L.length ? '<p>On the list, spelled nearly like that: ' + L.slice(0, 5).map(posName).join(' ') + '</p>' : ''); said = h || went.length;   // (the line above has who went, and where)
    if (k.length < 3 || to < 0) return said ? h : '<p class="muted">Nobody left on the list ' + (look.q ? 'fits that' : 'here') + '.</p>';
    if (taken.indexOf(k) >= 0 || all.some(function (x) { return is(x.n); })) return h;
    return h + (w.length < 2 ? '<p' + (said ? ' class="muted"' : '') + '>' + (said ? '' : 'Nobody left on the list has that name. ') + 'Somebody <b>new</b>? Type the first and the last name.</p>' :
      '<p>' + (said ? '' : 'Nobody left on the list has that name. ') + 'Somebody <b>new</b>? Then pick <b>' + esc(typed) + '</b> as</p><div class="controls">' + ['F', 'D', 'G'].map(function (y) { return b('add:' + y, G1[y], 'sm'); }).join('') + '</div>');
  }
  // a last name that begins with the same four letters: "Sergey Skvortsov" is Sergei Skvortsov on the list, and was picked beside him as somebody new
  function alike(n, w) { var N = n.split(/[\s-]+/).map(A.nameKey); return (w.length > 1 ? w.slice(1) : w).some(function (y) { return y.length > 2 && N.some(function (z, i) { return (i || N.length < 2) && z.indexOf(y.slice(0, 4)) === 0; }); }); }
  function owned(f) { var L = []; DP.E.teams.forEach(function (t) { (DP.E.rosters[t] || []).forEach(function (p) { if (f(A.nameKey(p.n), p.n)) L.push({ n: p.n, t: t }); }); }); return L; }

  // ------------------------------------------------------------------ my queue, my picks, what happened
  function queueHtml() {
    var v = R.v, my = v.my, to = place(); if (!my) return '<p class="muted">' + (cm() ? 'You are signed in as the commissioner, without a team: a team\'s queue is its own.' : 'You are watching.') + '</p>';
    var L = my.l.map(function (id) { return v.pool[id]; }).filter(Boolean);
    return (L.length > 1 ? '<p class="drr-qc">' + b('cmpq', ui.icon('compare') + (L.length > 2 ? 'Compare the first three' : 'Compare the two'), 'sm') + '</p>' : '') + (L.length ? '<ol class="drr-q">' + L.map(function (p, i) {
      return '<li><span class="num drr-qn">' + (i + 1) + '</span><div class="drr-pl">' + posName(p) + '<span class="drr-bio">' + esc([p.rk ? '#' + p.rk : p.dr ? '#' + p.dr[2] + ' in ' + p.dr[0] : '', p.club, from(p)].filter(Boolean).join(' · ')) + '</span></div><div class="drr-qb">' + (!i && to >= 0 && look.to === null && !(R.v.turn && R.v.turn.i === to) ? pickBtn(p, to, 1) : '') +
        '<button type="button" class="btn sm ghost" data-dr="up:' + esc(p.id) + '" aria-label="' + esc('Move up: ' + p.n) + '"' + (i ? '' : ' disabled') + '>▲</button><button type="button" class="btn sm ghost" data-dr="dn:' + esc(p.id) + '" aria-label="' + esc('Move down: ' + p.n) + '"' + (i < L.length - 1 ? '' : ' disabled') + '>▼</button><button type="button" class="btn sm ghost" data-dr="star:' + esc(p.id) + '" aria-label="' + esc('Take out of your queue: ' + p.n) + '">✕</button></div></li>';
    }).join('') + '</ol>' : '<p class="muted">Empty. Press ☆ beside a player to keep them here, in the order you want. Only you see it.</p>') +
      (R.went || []).map(wentTxt).filter(Boolean).map(function (x) { return '<p class="small muted drr-went">' + esc(x) + '</p>'; }).join('') +
      (v.settings.ahead && v.status !== 'done' ? '<label class="tog drr-auto"><input type="checkbox" data-dr="auto"' + (my.on ? ' checked' : '') + '><span>Pick from my queue when I\'m on the clock<span class="drr-bio">' + (my.on ? 'On: a few seconds after your turn starts, the first player still there is yours' + (R.mode === 'server' ? ', even with this page closed.' : '.') : 'Off: you make every pick yourself.') + '</span></span></label>' : '');
  }
  function mineHtml() {
    var v = R.v, t = R.me.t; if (!t) return '<p class="muted">No team.</p>'; var L = [], more = offersHtml() + '<p class="small muted drr-went">The players you have already: <a href="' + U.hash('team', t, { view: 'roster' }) + '" target="_blank" rel="noopener">your roster and minors</a> (a new tab).</p>'; v.order.forEach(function (x, i) { if (x.t === t) L.push(i); });
    return (L.length ? '<ol class="drr-q">' + L.map(function (i) {
      var x = v.order[i], p = v.pool[x.p]; return '<li><span class="num drr-qn">' + lab(i) + '</span><div class="drr-pl">' + (p ? posName(p) + '<span class="drr-bio">' + esc([p.club, from(p)].filter(Boolean).join(' · ')) + '</span>' : x.x === 1 ? '<b>Skipped</b><span class="drr-bio">Still yours to make, whenever you like</span>' : x.x === 2 ? '<span class="muted">Given up</span>' : v.turn && v.turn.i === i ? '<b>On the clock now</b>' : '<span class="muted">' + (v.status === 'live' ? 'in ' + many(A.until(v, i), 'pick') : 'to come') + '</span>') + (x.t !== x.f ? '<span class="drr-bio">from ' + esc(tn(x.f)) + '</span>' : '') + '</div></li>';
    }).join('') + '</ol>' : '<p class="muted">Your team has no pick in this draft.</p>') + more;
  }
  function logHtml() {
    var L = R.log.slice(-150).reverse(), can = R.me.t || cm();
    return (R.mode === 'server' && can ? '<form class="drr-chat" data-drchat><input type="text" maxlength="300" placeholder="Message the league" aria-label="Message to the league" autocomplete="off" id="dr-chat"><button class="btn sm">Send</button></form>' : '') +
      '<ol class="drr-log">' + L.map(function (e) { return '<li class="k-' + esc(e.k) + (e.u ? ' undone' : '') + '"><span class="faint num">' + clockT(e.at) + '</span> <span>' + esc(backT(A.sayLog(R.v, e))) + (e.u ? ' <span class="faint">(taken back)</span>' : '') + '</span></li>'; }).join('') + '</ol>';
  }

  // ------------------------------------------------------------------ the board: a line for each team, a column for each round
  // whoever has a team can press any pick: one that was made shows its player, one still to be made starts an offer (another team's: to
  // get it; their own: to give it). The commissioner gets the window with everything a pick can be told
  function offerable(x) { return !!(x && R.me.t && !x.p && x.x !== 2 && R.v.status !== 'done'); }
  function boardHtml(tv) {
    var v = R.v, me = tv ? null : R.me.t, F = A.firsts(v), Rn = [], at = v.turn ? v.turn.i : -1, by = {}; v.order.forEach(function (x, i) { by[x.r + ' ' + x.f] = i; if (Rn.indexOf(x.r) < 0) Rn.push(x.r); });
    return '<table class="drr-b" style="--n:' + Rn.length + '"><thead><tr><th scope="col">Team</th>' + Rn.map(function (r) { return '<th scope="col">Round ' + r + '</th>'; }).join('') + '</tr></thead><tbody>' + F.map(function (f) {
      return '<tr' + (f === me ? ' class="me"' : '') + '><th scope="row">' + U.teamBadge(f, tv ? '' : 'sm') + '<span class="drr-bt">' + esc(tn(f)) + '</span></th>' + Rn.map(function (r) {
        var i = by[r + ' ' + f], x = v.order[i]; if (!x) return '<td></td>'; var p = x.p && v.pool[x.p], own = x.t !== x.f ? '<span class="drr-own" title="' + esc('This pick is ' + U.poss(tn(x.t))) + '">' + U.teamBadge(x.t, 'sm') + '<span class="sr-only">' + esc(tn(x.t)) + '</span></span>' : '';
        var inn = '<span class="num drr-bl">' + lab(i) + '</span>' + own + (x.p ? '<b class="drr-bn' + (/\S{12}/.test(x.n) ? ' long' : '') + '">' + esc(x.n) + '</b><span class="drr-bio">' + esc([x.g, p && (p.club || p.team)].filter(Boolean).join(' · ')) + '</span>' : i === at ? '<b class="drr-bn">On the clock</b>' : x.x === 1 ? '<span class="drr-bn muted">Still to pick</span>' : x.x === 2 ? '<span class="drr-bn muted">Given up</span>' : own ? '<span class="drr-bn muted">' + esc(tn(x.t)) + '</span>' : '');
        return '<td class="' + (i === at ? 'now ' : '') + (x.p ? 'in g-' + x.g : '') + (x.t === me ? ' mine' : '') + '">' + (!tv && (cm() || x.p || offerable(x)) ? '<button type="button" data-dr="cell:' + i + '"' + (cm() || x.p ? '' : ' title="' + (x.t === me ? 'Offer this pick' : 'Offer a trade for this pick') + '"') + '>' + inn + '</button>' : '<div>' + inn + '</div>') + '</td>';
      }).join('') + '</tr>';
    }).join('') + '</tbody></table>';
  }

  // ------------------------------------------------------------------ dialogs
  function facts(p) {
    var hp = siteP(p), f = [[p.rk ? 'Tankathon rank' : 'NHL draft', p.rk ? '#' + p.rk : p.dr ? p.dr[0] + ', round ' + p.dr[1] + ', #' + p.dr[2] : 'not drafted'], ['Central Scouting', p.css], ['NHL club', p.club], ['Plays for', from(p)], ['Born', born(p)], ['Size', [p.ht, p.wt ? p.wt + ' lb' : ''].filter(Boolean).join(', ')], ['From', p.nat], [p.s && p.s.y ? p.s.y + (p.s.lg ? ' (' + p.s.lg + ')' : '') : 'This season', statTxt(p) || (p.x ? '' : 'no stats on this site')]];
    return '<div class="drr-card">' + (hp && DP.headshot && hp.nhl ? DP.headshot(hp, 72) : '') + '<dl>' + f.filter(function (x) { return x[1]; }).map(function (x) { return '<div><dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd></div>'; }).join('') + '</dl></div>';
  }
  function hrefOf(p) { return /^c:/.test(p.id) ? U.hash('draft', null, { p: p.id.slice(2) }) : siteP(p) ? U.hash('player', p.id) : /^n\d+$/.test(p.id) ? U.hash('radar', null, { p: p.id }) : ''; }   // (last: drafted, and not in Fantrax yet, so the Prospect Radar has the report)
  function noToast() { var t = U.qs('#toast'); if (t) t.style.display = 'none'; }   // (on a small phone it lay over the buttons of the question for six seconds)
  function who(id) {
    var p = R.v.pool[id]; if (!p) return; noToast(); var g = A.gone(R.v)[id], to = place(), href = hrefOf(p);
    var m = ui.modal('<h2>' + esc(p.n) + ' <span class="muted">' + G1[p.g] + '</span></h2>' + (g !== undefined ? '<p>Went at <b>' + lab(g) + '</b> to ' + esc(tn(R.v.order[g].t)) + '.</p>' : '') + wrong(g) + facts(p) + '<div class="controls">' + (g === undefined && to >= 0 ? '<button type="button" class="btn primary" data-a="pick">Pick at ' + lab(to) + (look.to !== null ? ' for ' + esc(tn(R.v.order[to].t)) : '') + '</button>' : '') + (g === undefined && R.v.my ? '<button type="button" class="btn" data-a="star">' + (inQ(id) ? 'Take out of my queue' : 'Add to my queue') + '</button>' : '') + '<button type="button" class="btn" data-a="cmp">' + ui.icon('compare') + 'Compare</button></div>' + (href ? '<p class="small"><a href="' + esc(href) + '" target="_blank" rel="noopener">Player page on this site</a> (a new tab; it has our own estimates too)</p>' : ''));
    m.onclick = function (e) { var a = e.target.closest('[data-a]'); if (!a) return; ui.closeModal(); if (a.dataset.a === 'pick') pick({ pid: id }, p.n, to); else if (a.dataset.a === 'back') act('mineback'); else if (a.dataset.a === 'cmp') compare(id); else star(id); };
  }
  // my own pick, and it was the wrong one: what can still be done, where one looks for it
  function wrong(g) {
    var v = R.v, x = g !== undefined && v.order[g]; if (!x || R.mode !== 'server' || x.t !== R.me.t || cm()) return '';
    return v.last && v.last.i === g && myBack() ? '<div class="controls"><button type="button" class="btn sm" data-a="back">Take ' + lab(g) + ' back</button></div>' : '<p class="small muted">Not who you wanted? Only the commissioner can change this pick now: ask them, directly or in the chat under History.</p>';
  }
  // one press on Pick asks once more: it is final as soon as the next team has picked
  function pick(w, name, to) {
    if (to < 0) return; var way = R.mode === 'server' && (R.out || R.unsure.filter(function (x) { return big(x.a); })[0]);
    if (way) { U.toast(cap1(way.w) + ' is still on its way. Wait for the answer: it stands at the top of the page', 6000); return; }
    var r = R, x = R.v.order[to], forT = look.to !== null, p = w.pid && R.v.pool[w.pid], team = x.t; noToast();
    var m = ui.modal('<h2>' + esc(name) + ' at ' + lab(to) + '?</h2><p class="drr-ask">' + U.teamChip(team, { b: 1 }) + ' takes ' + (p ? 'this player' : esc(name) + ', ' + G1[w.g].toLowerCase()) + ' with pick ' + lab(to) + '.</p>' + (p ? facts(p) : '') + (forT ? '' : '<p class="small muted">' + (R.v.settings.takeBack ? (R.v.order.some(function (y, i) { return i !== to && !y.p && y.x !== 2; }) ? 'You can take it back as long as nothing comes after it: the next pick, or a trade.' : 'It is the last pick of the draft: you can take it back for 10 minutes.') : 'Only the commissioner can take it back.') + '</p>') + (ends(to) ? '<p class="small">' + ends(to) + '</p>' : '') + '<div class="controls u-mb0"><button type="button" class="btn primary" data-a="yes" id="dr-yes">' + (forT ? 'Enter the pick' : 'Yes, make the pick') + '</button><button type="button" class="btn ghost" data-a="no">Not yet</button></div>');
    setTimeout(function () { var y = U.qs('#dr-yes', m); if (y) y.focus(); }, 40); asked = { to: to, pid: w.pid || '', was: x.p || '', t: team };
    m.onclick = function (e) {
      var a = e.target.closest('[data-a]'); if (!a) return; m.onclick = null; ui.closeModal(); if (a.dataset.a !== 'yes' || R !== r) return;
      send(Object.assign({ type: forT ? 'cm.pick' : 'pick', i: to }, forT && x.p ? { was: x.p } : {}, w)).then(function (ok) {
        if (!ok || R !== r) return; if (!forT) R.since = null; var s = R.v.last && R.v.last.i === to ? R.v.last.s : 0; look.to = null; look.q = ''; var q = U.qs('#dr-find', page && page.el); if (q) q.value = ''; changed();
        if (s && (forT || r.v.settings.takeBack || r.mode === 'practice')) U.undo((forT ? tn(team) + ' takes ' : 'You took ') + name + ' at ' + A.lab(r.v, to), function () { takeBack(s, forT); }), r.und = { s: s, x: U.qs('#toast').textContent }; else U.toast('Picked: ' + name);
      });
    };
  }
  // the question is still there and the board has moved on: the player went, the commissioner made the pick, it was traded
  var asked = null;
  function askedNow() {
    var y = asked && U.qs('#dr-yes'); if (!y || !y.getClientRects().length) { asked = null; return; } var v = R && R.v, x = v && v.order[asked.to], g = v && asked.pid ? A.gone(v)[asked.pid] : undefined;
    var no = !x || v.status !== 'live' ? 'The draft isn\'t running any more.' : (x.p || '') !== asked.was ? lab(asked.to) + (x.p ? ' has just been made: ' + x.n + '.' : ' has changed.') : x.t !== asked.t ? lab(asked.to) + ' belongs to ' + tn(x.t) + ' now.' : g !== undefined ? v.order[g].n + ' has just gone to ' + tn(v.order[g].t) + ' at ' + lab(g) + '.' : v.paused && look.to === null ? 'The draft is paused.' : '';
    y.disabled = !!no; var p = U.qs('#dr-askno'); if (!p && !no) return; if (!p) { p = document.createElement('p'); p.id = 'dr-askno'; p.className = 'bad'; p.setAttribute('role', 'alert'); y.parentNode.parentNode.insertBefore(p, y.parentNode); } if (p.textContent !== no) p.textContent = no;
  }
  function takeBack(s, asCm) {
    if (R.mode === 'practice') { var n = 0; while (R.v.last && R.v.last.s >= s && n++ < 90) { A.apply(R.S, { at: Date.now(), by: { t: null, c: 1 }, a: { type: 'cm.undo', s: R.v.last.s } }); practiceView(); } keep(); changed(); return; }
    var on = R.v.my && R.v.my.on; send({ type: asCm ? 'cm.undo' : 'undo', s: s }).then(function (ok) { if (ok && on && !asCm && R && R.v && R.v.my && !R.v.my.on) U.toast('Taken back. Your queue no longer picks by itself, or it would take the same player again: switch it back on under ' + (page.wide ? 'My queue' : 'Mine') + ' when you are ready', 9000); });
  }
  function star(id) {
    var on = inQ(id), p = R.v.pool[id], my = R.v.my, go = function (y) { if (!y || !R || !R.v) return; send({ type: 'queue', op: on ? 'del' : 'add', pid: id }).then(function (ok) { if (ok && p) U.toast(on ? p.n + ' is out of your queue' : p.n + ' is in your queue'); }); };
    if (!on && p && my && my.on && !my.l.length && upNow()) ui.ask('Take ' + p.n + ' at ' + lab(R.v.turn.i) + '? You\'re on the clock and your queue picks for you, so the first player you put in it is your pick a few seconds later.', 'Take ' + brief(p.n)).then(go); else go(1);
  }
  function upNow() { var v = R.v, T = v.turn; return !!(T && v.status === 'live' && !v.paused && T.t === R.me.t); }
  function auto(box) {
    var v = R.v, on = box.checked, p = v.my && v.pool[v.my.l[0]], go = function (y) { if (y) send({ type: 'queue', op: 'on', on: on ? 1 : 0 }).then(function (ok) { if (!ok && R && R.v && R.v.my) box.checked = !!R.v.my.on; }); else box.checked = !on; };   // (it stood there as it was pressed, whatever the draft said)
    if (on && p && upNow()) ui.ask('Take ' + p.n + ' at ' + lab(v.turn.i) + '? You\'re on the clock: with this on, the first player of your queue is your pick in a few seconds.', 'Take ' + brief(p.n)).then(go); else go(1);
  }
  // a pick on the board, for whoever runs the draft
  function cell(i) {
    var v = R.v, x = v.order[i]; if (!x) return; if (!cm()) { if (x.p) who(x.p); else if (offerable(x)) offerPick(i); return; }
    var a = function (k, l, c) { return '<button type="button" class="btn' + (c || '') + '" data-a="' + k + '">' + l + '</button>'; }, live = v.status === 'live';
    var before = v.turn && i < v.turn.i, m = ui.modal('<h2>Pick ' + lab(i) + '</h2><p class="drr-ask">' + U.teamChip(x.t, { b: 1 }) + (x.t !== x.f ? ' <span class="muted">from ' + esc(tn(x.f)) + '</span>' : '') + (x.p ? '<br>' + esc(x.n) + (x.how === 'q' ? ' <span class="muted">(from the team\'s queue)</span>' : x.how === 'cm' ? ' <span class="muted">(entered by the commissioner)</span>' : '') : x.x ? '<br><span class="muted">' + (x.x === 1 ? 'Still to pick' : 'Given up') + '</span>' : '') + '</p><div class="controls">' +
      (x.p ? a('who', 'About this player') + (live ? a('other', 'Change the player') : '') + a('clear', 'Take this pick off the board') : (live && x.x !== 2 ? a('for', 'Enter this pick', ' primary') : '') + (x.x ? a('open', x.x === 2 ? 'Not given up after all' : before ? 'Put them on the clock now' : 'Not skipped after all') : live ? a('skip', 'Skip for now') : '') + (x.x !== 2 ? a('gone', 'Nobody makes this pick') : '') + (offerable(x) ? a('ofr', x.t === R.me.t ? 'Offer it in a trade' : 'Offer a trade for it') : '')) + '</div>' + (!x.p && x.x !== 2 && v.status !== 'done' ? '<div class="controls u-mb0"><label>Traded to ' + teamPick('dr-own', x.t) + '</label>' + '<button type="button" class="btn" data-a="own" disabled>Trade it</button>' + '</div>' : ''));
    // (the trade was made the moment another team stood in the list, with the arrow keys at the first one passed)
    m.onchange = function (e) { if (e.target.id === 'dr-own') U.qs('[data-a="own"]', m).disabled = e.target.value === x.t; };
    // what a press did is said, with the way back: three of these change the board and nothing on it moved where one was looking
    var did = function (type, more, txt) { var r = R; send(Object.assign({ type: type, i: i }, more)).then(function (ok) { if (!ok || R !== r) return; var u = r.v.last; if (u) U.undo(txt(), function () { takeBack(u.s, true); }); else U.toast(txt()); }); }, T1 = tn(x.t);
    m.onclick = function (e) {
      var y = e.target.closest('[data-a]'); if (!y) return; y = y.dataset.a; var to = U.qs('#dr-own', m); to = to && to.value; ui.closeModal();
      if (y === 'who') setTimeout(function () { who(x.p); }, 30); else if (y === 'for' || y === 'other') { look.to = i; look.was = x.p || ''; look.mid = ''; look.ph = 'players'; changed(); } else if (y === 'ofr') setTimeout(function () { offerPick(i); }, 30);
      else if (y === 'clear') did('cm.clear', { was: x.p }, function () { return x.n + ' is off the board and can be picked again. ' + lab(i) + ' is still to be made by ' + T1 + ', at any moment'; }); else if (y === 'own') did('cm.trade', { i: undefined, picks: [[i, x.t, to]] }, function () { return lab(i) + ' belongs to ' + tn(to) + ' now'; });
      else did('cm.' + y, null, function () { var T = R.v.turn; return y === 'gone' ? 'Nobody makes ' + lab(i) + ' any more' : y === 'skip' ? T1 + ' is skipped at ' + lab(i) + ', and can still make it' : T && T.i === i ? T1 + ' is on the clock with ' + lab(i) : lab(i) + ' is to be made in its turn'; });
    };
  }
  function teamPick(id, sel, blank) { return '<select id="' + id + '" aria-label="Team">' + (blank ? '<option value="">' + esc(blank) + '</option>' : '') + R.v.teams.map(function (x) { return '<option value="' + esc(x.t) + '"' + (x.t === sel ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select>'; }
  function tradeBox() {
    var v = R.v, a = v.turn ? v.turn.t : v.teams[0].t, z = '', on = {}, m = ui.modal('<h2>Trade picks</h2><p class="small muted">Tick the picks that change hands. Players in the same trade are Fantrax\'s business.</p><div class="dd-tr drr-ask drr-tk" id="dr-tr"></div><p id="dr-ts" role="status"></p><div class="controls u-mb0"><button type="button" class="btn primary" id="dr-do">Trade them</button></div>'), box = U.qs('#dr-tr', m);
    var side = function (id, t, l) { var L = []; v.order.forEach(function (x, i) { if (t && x.t === t && !x.p && x.x !== 2) L.push(i); }); return '<div><label>' + l + ' ' + teamPick(id, t, id === 'dr-z' ? 'Pick a team' : '') + '</label>' + L.map(function (i) { return '<label class="tog"><input type="checkbox" value="' + i + '"' + (on[i] ? ' checked' : '') + '>' + lab(i) + (v.order[i].f !== t ? ' <span class="muted">from ' + esc(tn(v.order[i].f)) + '</span>' : '') + '</label>'; }).join('') + (t && !L.length ? '<p class="small muted">No picks left to trade.</p>' : '') + '</div>'; };
    var said = function () { var g = [], w = []; v.order.forEach(function (x, i) { if (on[i]) (x.t === a ? g : w).push({ l: lab(i) }); }); U.qs('#dr-ts', m).innerHTML = g.length + w.length && z && z !== a ? '<b>' + esc(A.movesTxt(v, { a: a, z: z, g: g, w: w })) + '.</b>' : 'Tick the picks: what goes where stands here.'; };
    var draw = function () { box.innerHTML = side('dr-a', a, 'This team gives') + side('dr-z', z, 'This team gives back'); said(); }; draw();
    box.onchange = function (e) { var id = e.target.id; if (id === 'dr-a' || id === 'dr-z') { if (id === 'dr-a') a = e.target.value; else z = e.target.value; on = {}; draw(); U.qs('#' + id, box).focus(); } else { on[e.target.value] = e.target.checked; said(); } };
    U.qs('#dr-do', m).onclick = function () {
      var L = Object.keys(on).filter(function (i) { return on[i]; }).map(Number); if (!z || a === z) { U.toast('Pick two teams'); return; } if (!L.length) { U.toast('Tick at least one pick'); return; }
      ui.closeModal(); send({ type: 'cm.trade', picks: L.map(function (i) { var t = v.order[i].t; return [i, t, t === a ? z : a]; }) }).then(function (ok) { if (ok) U.toast('Traded: it is in the history'); });
    };
  }
  function orderBox() {
    var was = A.firsts(R.v), L = was.slice(), m = ui.modal('<h2>The order</h2><p class="small muted">The first team picks first, in every round. A traded pick keeps its place and its new owner.</p><ol class="dd-set" id="dr-or"></ol><div class="controls u-mb0"><button type="button" class="btn primary" id="dr-do">Set this order</button></div>'), box = U.qs('#dr-or', m);
    var draw = function () { box.innerHTML = L.map(function (t, i) { return '<li><span class="num drr-qn">' + (i + 1) + '</span>' + U.teamChip(t) + '<button type="button" class="btn sm" data-u="' + i + '" aria-label="' + esc('Up: ' + tn(t)) + '"' + (i ? '' : ' disabled') + '>▲</button><button type="button" class="btn sm" data-d="' + i + '" aria-label="' + esc('Down: ' + tn(t)) + '"' + (i < L.length - 1 ? '' : ' disabled') + '>▼</button></li>'; }).join(''); }; draw();
    box.onclick = function (e) { var y = e.target.closest('button'); if (!y) return; var i = +(y.dataset.u || y.dataset.d), j = y.dataset.u !== undefined ? i - 1 : i + 1, t = L[i]; L[i] = L[j]; L[j] = t; draw(); var f = U.qs('[data-' + (y.dataset.u !== undefined ? 'u' : 'd') + '="' + j + '"]', box); if (f) f.focus(); };
    U.qs('#dr-do', m).onclick = function () { ui.closeModal(); send({ type: 'cm.order', was: was, teams: L }).then(function (ok) { if (ok) U.toast('The order is set'); }); };
  }
  var CLOCKS = [[0, 'No limit'], [30, '30 seconds'], [60, '1 minute'], [120, '2 minutes'], [300, '5 minutes'], [900, '15 minutes'], [3600, '1 hour'], [14400, '4 hours'], [28800, '8 hours'], [86400, '24 hours']];
  function sel(id, L, cur) { return '<select id="' + id + '">' + (L.some(function (x) { return x[0] === cur; }) ? L : L.concat([[cur, A.secsTxt(cur)]])).map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === cur ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select>'; }
  var ONTIME = [['say', 'The room says so, nothing else'], ['skip', 'The team is skipped, and can pick later']];
  var STILL = [[0, 'Never'], [900, '15 minutes'], [1800, '30 minutes'], [3600, '1 hour'], [7200, '2 hours'], [14400, '4 hours'], [28800, '8 hours'], [86400, '24 hours']];
  var TELL = [[0, 'Never'], [3600, '1 hour'], [7200, '2 hours'], [14400, '4 hours'], [28800, '8 hours'], [43200, '12 hours'], [86400, '24 hours'], [129600, '36 hours'], [172800, '48 hours'], [259200, '72 hours'], [604800, '7 days']];
  function rulesHtml(s, prac, on) { return '<label>Time per pick ' + sel('dr-time', CLOCKS, s.clock) + '</label><label id="dr-ontl"' + (s.clock ? '' : ' hidden') + '>When it runs out ' + sel('dr-ont', ONTIME, s.onTime) + '</label>' + (prac ? '' : '<label>Remind a team that is still up after ' + sel('dr-still', STILL, s.still) + '<span class="small muted">One message to its phone or email, if it has set that up (the bell)</span></label><label>Tell the commissioner when a team is still up after ' + sel('dr-tell', TELL, A.tellSecs({ settings: s })) + '<span class="small muted">It stands on the commissioner\'s page, and goes to their phone or email if they have set that up (the bell)</span></label>') + '<label class="tog"><input type="checkbox" id="dr-ahead"' + (s.ahead ? ' checked' : '') + '>A team may let its queue pick for it</label><label class="tog"><input type="checkbox" id="dr-tb"' + (s.takeBack ? ' checked' : '') + '>A team may take its own pick back until the next one (the last one: for 10 minutes)</label>' +
    (prac ? '' : '<label class="tog"><input type="checkbox" id="dr-ofok"' + (A.offerOk({ settings: s }) ? ' checked' : '') + (on ? ' disabled' : '') + '><span>A trade two teams agree on in the room waits for the commissioner\'s OK<span class="small muted drr-bio">' + (on ? 'Decided before the start' : 'Without it their yes is the trade. It can\'t be changed after the start') + '</span></span></label>'); }
  // (without a limit nothing runs out; and only then is the commissioner told by itself, unless they chose something else)
  function rulesLive(m) {
    var none = U.qs('#dr-time', m).value === '0'; U.qs('#dr-time', m).onchange = function (e) {
      var n = e.target.value === '0', y = U.qs('#dr-tell', m); U.qs('#dr-ontl', m).hidden = n; if (y && n !== none && y.value === (none ? '86400' : '0')) y.value = n ? '86400' : '0'; none = n;
    };
  }
  function rulesFrom(m) { var p = { clock: +U.qs('#dr-time', m).value, onTime: U.qs('#dr-ont', m).value, ahead: U.qs('#dr-ahead', m).checked, takeBack: U.qs('#dr-tb', m).checked, still: U.qs('#dr-still', m) ? +U.qs('#dr-still', m).value : undefined, tell: U.qs('#dr-tell', m) ? +U.qs('#dr-tell', m).value : undefined }, k = U.qs('#dr-ofok', m); if (k && !k.disabled) p.offerOk = k.checked; return p; }
  function rulesBox() {
    var s = R.v.settings, m = ui.modal('<h2>Rules of this draft</h2><div class="drr-form">' + rulesHtml(s, R.mode === 'practice', R.v.status !== 'setup') + (R.mode === 'practice' ? '<label>The computer picks after ' + sel('dr-bot', [[1, '1 second'], [3, '3 seconds'], [8, '8 seconds'], [20, '20 seconds']], s.botSecs) + '</label>' : '') + '</div><div class="controls u-mb0"><button type="button" class="btn primary" id="dr-do">Save</button></div>');
    rulesLive(m); U.qs('#dr-do', m).onclick = function () { var p = rulesFrom(m), y = U.qs('#dr-bot', m); if (y) p.botSecs = +y.value; if (p.still === undefined) { delete p.still; delete p.tell; } ui.closeModal(); if (Object.keys(p).some(function (k) { return p[k] !== s[k]; })) send({ type: 'cm.settings', patch: p }).then(function (ok) { if (ok) U.toast('Saved. It is in the history'); }); };
  }
  // ------------------------------------------------------------------ a dialog that goes along with the draft while it is open
  // draw() gives what stands in it now: drawn again after every change of the board, with the keyboard where it was (by data-a)
  var going = null;
  function goAlong(html, draw, press) {
    var m = ui.modal(html), box = U.qs('.drr-go1', m), g = going = { box: box, was: null, now: function () {
      var h = draw(); if (h === g.was) return; g.was = h; var a = document.activeElement, k = a && box.contains(a) ? a.dataset.a : ''; box.innerHTML = h; if (!k) return;
      var y = U.qsa('[data-a]', box).filter(function (z) { return z.dataset.a === k && !z.disabled; })[0] || U.qs('#modal-close'); if (y) y.focus({ preventScroll: true });
    } };
    m.onclick = function (e) { var y = e.target.closest('[data-a]'), k = y && y.dataset.a, c = k ? k.indexOf(':') : 0; if (k && y.tagName === 'BUTTON' && g.box.isConnected) press(c < 0 ? k : k.slice(0, c), c < 0 ? '' : k.slice(c + 1)); }; m.onchange = null; g.now(); return m;
  }
  function goingNow() { if (!R || !R.v || !going.box.isConnected || !going.box.getClientRects().length) { going = null; return; } going.now(); }
  function a1(k, l, c, no) { return '<button type="button" class="btn ' + (c || '') + '" data-a="' + esc(k) + '"' + (no ? ' disabled' : '') + '>' + l + '</button>'; }

  // ------------------------------------------------------------------ two or three players side by side
  // what the site knows of a player and shows elsewhere, facts only: the list's own, and more where this device has it (birthday, shooting
  // hand, last season, the scouting lists). Left out: our notes on what a player would bring a team here, our estimates, look-alikes
  var CMP = 3, sited = null;
  function moreOf(p) {
    var E = DP.E, o = {}, r = /^c:/.test(p.id) && DP.draftView().by[p.id.slice(2)];
    if (r) { var y = r.b || {}, l = y.last_season; o.dob = r.dob; o.sh = y.shoots; o.now = r.s && r.s.gp ? [[r.lg || '', r.team || '', r.s.gp, r.s.g, r.s.a, r.s.pts]] : []; o.last = l && l.gp && l.pts !== undefined ? [[l.league || '', l.team || '', l.gp, l.g, l.a, l.pts]] : []; o.ranks = (y.sources || []).filter(function (x) { return x.rank && x.name !== 'Tankathon'; }).map(function (x) { return x.name + ' #' + x.rank; }); o.style = y.style; return o; }
    if (!sited) { sited = {}; E.prospectPool().forEach(function (x) { sited[x.p.id] = x.p; }); } var q = sited[p.id] || E.byId[p.id]; if (!q) return o;
    var T = (DP.prospects || {})['draft' + DP.yr(0)] || [], pre = T.filter(function (x) { return x.pre && (x.fid === q.id || x.nhl && q.nhl && String(x.nhl) === String(q.nhl)); })[0];
    o.dob = q.dob; o.sh = q.sh; o.now = E.seasonLines(q); o.last = E.seasonLines(q, 1); o.style = pre && pre.pre.style; o.note = DP.notes ? DP.notes.text(q) : ''; return o;
  }
  // "May 12, 2009, 17 years old"; of next June's class the site has the month only, and in that month nobody can say how old
  function bornTxt(p, dob) {
    var m = /^(\d{4})-(\d\d)(?:-(\d\d))?/.exec(dob || p.dob || ''), d = DP.E.now(), n, k; if (!m) return ''; k = d.getMonth() + 1 - m[2]; n = d.getFullYear() - m[1] - (k < 0 || !k && d.getDate() < +(m[3] || 0) ? 1 : 0);
    return MON[+m[2] - 1] + (m[3] ? ' ' + +m[3] + ',' : '') + ' ' + m[1] + (k || m[3] ? ', ' + n + ' years old' : '');
  }
  function lineTxt(g, l) { return '<span class="drr-ln">' + esc([l[0], l[1] && String(l[1]).indexOf('(' + l[0] + ')') < 0 ? l[1] : String(l[1] || '').replace(' (' + l[0] + ')', '')].filter(Boolean).join(', ')) + '<b>' + (g === 'G' ? l[2] + ' GP, ' + l[3] + ' W, ' + (+l[4]).toFixed(2) + ' GAA, ' + pc(+l[5]) : l[2] + ' GP, ' + l[3] + ' G, ' + l[4] + ' A, ' + l[5] + ' P') + '</b></span>'; }
  function cmpRows(P) {
    var M = P.map(moreOf), row = function (l, f) { var c = P.map(function (p, i) { return f(p, M[i]) || ''; }); return c.some(Boolean) ? [l, c] : null; }, txt = function (f) { return function (p, m) { return esc(f(p, m) || ''); }; };
    var lines = function (k, own) { return function (p, m) { var L = m[k] || []; return L.length ? L.slice(0, 3).map(function (l) { return lineTxt(p.g, l); }).join('') : own && p.s && !!p.s.y === (k === 'last') && !m[k] ? lineTxt(p.g, [p.lg || '', p.team || ''].concat(p.s.l)) : ''; }; };
    return [row('Position', txt(function (p) { return G1[p.g] + (p.pos && p.pos !== p.g ? ', ' + p.pos : ''); })), row('Born', txt(function (p, m) { return bornTxt(p, m.dob); })), row('Size', txt(function (p) { return [p.ht, p.wt ? p.wt + ' lb' : ''].filter(Boolean).join(', '); })),
      row(P.every(function (p) { return p.g === 'G'; }) ? 'Catches' : P.some(function (p) { return p.g === 'G'; }) ? 'Shoots, catches' : 'Shoots', txt(function (p, m) { return m.sh === 'L' ? 'Left' : m.sh === 'R' ? 'Right' : ''; })), row('From', txt(function (p) { return p.nat; })), row('NHL club', txt(function (p) { return p.club; })),
      row('NHL draft', txt(function (p) { return p.rk ? 'next June' : p.dr ? p.dr[0] + ', round ' + p.dr[1] + ', #' + p.dr[2] : 'not drafted'; })), row('Tankathon rank', txt(function (p) { return p.rk ? '#' + p.rk : ''; })), row('Central Scouting', txt(function (p) { return p.css; })), row('Other rankings', txt(function (p, m) { return (m.ranks || []).join(', '); })),
      row('Plays for', txt(from)), row('This season', lines('now', 1)), row('Last season', lines('last', 1)), row('Style', txt(function (p, m) { return m.style && p.g !== 'G' && !/^(forward|defense|goalie|[CDGFW])$/i.test(m.style) ? m.style : ''; })), row('My note', txt(function (p, m) { return m.note; }))].filter(Boolean);
  }
  // "Compare" beside a player: the first one waits for a second, from the list, the queue, a card or the field here. A new one after two starts anew
  function compare(id) {
    var c = look.cmp = look.cmp.filter(function (x) { return R.v.pool[x]; }); if (id && c.indexOf(id) < 0) look.cmp = c.length === 1 ? c.concat(id) : [id]; if (look.cmp.length > 1) look.cmpAdd = 0; compareBox();
  }
  function compareBox() {
    noToast(); var said = {}, q = '', gone = function (id) { return A.gone(R.v)[id]; };
    var found = function () {   // who can stand beside them: my queue first, then the list as it is sorted; or whoever was typed
      var w = q.trim().split(/\s+/).map(A.nameKey).filter(Boolean), v = R.v, L = w.length ? A.left(v).filter(function (p) { var k = A.nameKey(p.n + ' ' + (p.club || '') + ' ' + from(p)); return w.every(function (y) { return k.indexOf(y) >= 0; }); }) : (v.my ? v.my.l.map(function (id) { return v.pool[id]; }).filter(Boolean) : []).concat(rows(), A.left(v));
      return L.filter(function (p, i) { return look.cmp.indexOf(p.id) < 0 && L.indexOf(p) === i && gone(p.id) === undefined; }).slice(0, w.length ? 8 : 6);
    };
    var list = function () { var L = found(); return L.length ? L.map(function (p) { return a1('add:' + p.id, pos(p) + ' ' + esc(p.n) + ' <span class="muted">' + esc([p.rk ? '#' + p.rk : p.dr ? '#' + p.dr[2] + ' in ' + p.dr[0] : '', inQ(p.id) ? 'in your queue' : p.club || p.lg].filter(Boolean).join(', ')) + '</span>', 'sm'); }).join('') : '<p class="small muted">Nobody left on the list fits that.</p>'; };
    var m = goAlong('<h2>Compare</h2><div class="drr-go1"></div><div id="dr-cf" class="drr-cf"><label><span id="dr-cw"></span><input type="search" id="dr-cq" autocomplete="off" enterkeyhint="search" placeholder="Type a name, team or league"></label><div class="drr-ca" id="dr-cl"></div></div>', function () {
      var v = R.v, C = look.cmp = look.cmp.filter(function (x) { return v.pool[x]; }), P = C.map(function (id) { return v.pool[id]; }), to = place(), T = v.turn, mine = T && v.status === 'live' && !v.paused && T.t === R.me.t && look.to === null, n = P.length;
      C.forEach(function (id) { var g = gone(id); if (g !== undefined && said[id] === 0) U.say(v.pool[id].n + ' went to ' + tn(v.order[g].t) + ' at ' + lab(g)); said[id] = g === undefined ? 0 : 1; });
      var f = U.qs('#dr-cf'), l = U.qs('#dr-cl'); if (f) { f.hidden = n >= CMP || n > 1 && !look.cmpAdd; U.qs('#dr-cw').textContent = n ? 'Compare with' : 'Find a player'; } if (l && !f.hidden) { var h = list(); if (l.dataset.was !== h) { l.dataset.was = h; l.innerHTML = h; } }
      var cell = function (p, r) { return '<td role="cell">' + (r || '<span class="muted">–</span>') + '</td>'; };
      return (mine ? '<p class="drr-cn"><b>You\'re on the clock</b> with pick ' + lab(T.i) + clk() + '</p>' : '') + (n < 1 ? '<p>Choose the first of two or three.</p>' : '<table class="drr-c" role="table" style="--n:' + n + '"><thead role="rowgroup"><tr role="row"><td role="cell" class="drr-c0"></td>' + P.map(function (p) {
        var g = gone(p.id); return '<th role="columnheader" scope="col"' + (g !== undefined ? ' class="drr-gn"' : '') + '><span class="drr-cp">' + pos(p) + ' ' + esc(p.n) + '</span>' + (g !== undefined ? '<span class="drr-cg">' + (v.order[g].t === R.me.t ? 'You took this player at ' + lab(g) : 'Went to ' + esc(tn(v.order[g].t)) + ' at ' + lab(g)) + '</span>' : to >= 0 ? a1('pick:' + p.id, 'Pick at ' + lab(to), 'sm primary') : '') +
          '<span class="drr-cx">' + (g === undefined && v.my ? '<button type="button" class="btn sm ghost drr-star" data-a="star:' + esc(p.id) + '" aria-pressed="' + inQ(p.id) + '" aria-label="' + esc((inQ(p.id) ? 'In your queue: ' : 'Add to your queue: ') + p.n) + '" title="' + (inQ(p.id) ? 'In your queue' : 'Add to your queue') + '">' + (inQ(p.id) ? '★' : '☆') + '</button>' : '') + (n > 1 ? '<button type="button" class="btn sm ghost" data-a="out:' + esc(p.id) + '" aria-label="' + esc('Take out of the comparison: ' + p.n) + '" title="Take out">✕</button>' : '') + '</span></th>';
      }).join('') + '</tr></thead><tbody role="rowgroup">' + (n < 2 ? '' : cmpRows(P).map(function (x) { return '<tr role="row"><th role="rowheader" scope="row">' + x[0] + '</th>' + x[1].map(function (r, i) { return cell(P[i], r); }).join('') + '</tr>'; }).join('')) + '</tbody></table>') +
        (n > 1 && n < CMP && !look.cmpAdd ? '<div class="controls">' + a1('third', 'Add a third', 'sm') + '</div>' : '') + (n > 1 ? '<p class="small muted">– means this site has nothing on it.' + (P.some(function (p) { return p.rk; }) ? ' Of next June\'s class it knows only the month of birth.' : '') + '</p>' : '');
    }, function (k, arg) {
      if (k === 'add') { look.cmp = look.cmp.concat(arg).slice(0, CMP); look.cmpAdd = 0; q = ''; U.qs('#dr-cq', m).value = ''; redo(); var bg = U.qs('#modal-bg'); if (bg) bg.scrollTop = 0; var x = U.qs('[data-a^="star:"], [data-a^="out:"]', m); if (x) x.focus({ preventScroll: true }); }
      else if (k === 'out') { look.cmp = look.cmp.filter(function (x) { return x !== arg; }); look.cmpAdd = 0; redo(); if (look.cmp.length < 2) U.qs('#dr-cq', m).focus(); }
      else if (k === 'third') { look.cmpAdd = 1; redo(); var i = U.qs('#dr-cq', m); i.focus(); i.scrollIntoView({ block: 'center' }); } else if (k === 'star') star(arg);
      else if (k === 'pick') { var p = R.v.pool[arg]; ui.closeModal(); pick({ pid: arg }, p.n, place()); }
    }), redo = function () { going.was = null; going.now(); page.draw(); };
    U.qs('#dr-cq', m).addEventListener('input', function () { q = this.value; going.was = null; going.now(); });
    U.qs('#dr-cq', m).addEventListener('keydown', function (e) { if (e.key !== 'Enter') return; e.preventDefault(); var y = U.qs('#dr-cl button', m); if (y && q.trim()) y.click(); });
    if (look.cmp.length < 2 && page.wide) setTimeout(function () { var i = U.qs('#dr-cq', m); if (i && !U.qs('#dr-cf', m).hidden) i.focus(); }, 40);
  }

  // ------------------------------------------------------------------ offers: a trade of picks two teams agree on (the rules: draft-core.js)
  // Computer teams (a practice, a try-out) say no to everything, and the page says so before one is sent. What this device has said of an
  // offer, and what "OK" was pressed for, is kept by its name and how far it was
  var OK1 = 'dr_offers';
  function ofs() { return R && R.v && R.v.of || []; }
  function ofOn(o) { return o.st === 'open' || o.st === 'yes'; }
  function ofKey(o) { return o.id + ':' + o.st + (o.un ? '-' : ''); }
  function ofMem(k, key) { var w = U.store.get(OK1, null), me = visitKey(R.v); if (!w || w.k !== me) w = { k: me, t: [], a: [] }; if (key === undefined) return w[k]; if (w[k].indexOf(key) >= 0) return false; w[k] = w[k].concat(key).slice(-80); U.store.set(OK1, w); return true; }
  function botT(t) { return R.mode === 'practice' ? t !== R.me.t : (R.v.bots || []).indexOf(t) >= 0; }
  // to me: something to answer; what came of one I didn't end myself; to the commissioner: an agreed trade
  function ofAsk() { return ofs().filter(function (o) { return o.st === 'open' && o.z === R.me.t; }); }
  function ofDeals() { return cm() && R.mode === 'server' ? ofs().filter(function (o) { return o.st === 'yes'; }) : []; }
  function ofNews() {
    var t = R.me.t, seen = ofMem('a'); return !t ? [] : ofs().filter(function (o) { return (o.st === 'yes' ? o.a === t && !cm() : o.st !== 'open' && !(o.me && !o.un) && !(cm() && R.mode === 'server' && (o.un || o.st === 'done' || o.st === 'cmno'))) && (o.a === t || o.z === t) && seen.indexOf(ofKey(o)) < 0; }).filter(function (o) { return !old(o); }).sort(function (x, y) { return (y.end || y.yat) - (x.end || x.yat); });
  }
  // a no that is no news any more: it came with another offer, or the two have made a newer one since (it stood beside that one, and read as the answer to it)
  function old(o) { return !!o.ctr || !o.un && ['no', 'back', 'dead'].indexOf(o.st) >= 0 && ofs().some(function (y) { return y.at > o.end && (y.a === o.a && y.z === o.z || y.a === o.z && y.z === o.a); }); }
  function offersSeen() { ofNews().forEach(function (o) { ofMem('a', ofKey(o)); }); }
  // a new one: read out, and said on every other page of the site, once on this device
  function offersNew() {
    if (page && page.tv && shown()) return; var x = ofAsk().map(function (o) { return [o, A.offerSay(R.v, o, R.me.t)]; }).concat(ofDeals().map(function (o) { return [o, tn(o.a) + ' and ' + tn(o.z) + ' agreed on a trade: ' + A.movesTxt(R.v, o)]; }), ofNews().map(function (o) { return [o, A.offerSay(R.v, o, R.me.t)]; }));
    x = x.filter(function (y) { return ofMem('t', ofKey(y[0])); }); if (!x.length) return; if (shown()) U.say(x[0][1]); else if (R.mode === 'server') U.toastLink(x[0][1], 'To the draft room', '#/draft-room');
  }
  function onClock(L) { var T = R.v.turn; return T && R.v.status === 'live' && L.some(function (p) { return p.i === T.i; }) ? A.lab(R.v, T.i) + ' is on the clock now, and the draft doesn\'t wait for an answer.' : ''; }
  function offersNote() {
    var v = R.v, I = ofAsk(), D = ofDeals(), N = ofNews(), h = '';
    if (I.length > 2) h += '<div class="callout drr-note">' + ui.icon('swap') + '<span><b>' + I.length + ' offers of a trade</b> wait for your answer.</span>' + b('offers', 'Look at them', 'sm primary') + '</div>';
    else I.forEach(function (o) { var c = onClock(o.g.concat(o.w)); h += '<div class="callout drr-note" data-ofr="' + esc(o.id) + '">' + ui.icon('swap') + '<span><b>' + esc(tn(o.a)) + (o.re ? ' sent your offer back, changed:' : ' offers you a trade:') + '</b> ' + esc(A.swapTxt(o, R.me.t)) + '.' + (c ? ' ' + c : '') + '</span>' + b('offer:' + o.id, 'Look at it', 'sm primary') + '</div>'; });
    D.slice(0, 3).forEach(function (o) { var c = onClock(o.g.concat(o.w)); h += '<div class="callout drr-note drr-late" data-ofr="' + esc(o.id) + '">' + ui.icon('swap') + '<span><b>' + esc(tn(o.a)) + ' and ' + esc(tn(o.z)) + ' agreed on a trade:</b> ' + esc(A.movesTxt(v, o)) + '.' + (c ? ' ' + c : '') + '</span>' + b('deal:' + o.id, 'Enter the trade', 'sm primary') + b('nodeal:' + o.id, 'Say no', 'sm ghost') + '</div>'; });
    if (D.length > 3) h += '<div class="callout drr-note"><span>' + many(D.length - 3, 'more trade') + ' after ' + (D.length > 4 ? 'these' : 'this') + ' wait for you.</span></div>';
    // agreed and not entered yet: said to both for as long as it is so (it stood under My picks alone, and the board looked as if nothing had come of it)
    ofs().forEach(function (o) { if (o.st === 'yes' && !cm() && (o.a === R.me.t || o.z === R.me.t) && N.indexOf(o) < 0) h += '<div class="callout drr-note" data-ofr="' + esc(o.id) + '">' + ui.icon('swap') + '<span><b>Agreed with ' + esc(tn(o.a === R.me.t ? o.z : o.a)) + ', not made yet:</b> ' + esc(A.swapTxt(o, R.me.t)) + '. It waits for the commissioner.</span></div>'; });
    if (N.length) h += '<div class="callout drr-note" id="dr-ofn">' + ui.icon('swap') + '<span>' + N.slice(0, 2).map(function (o) { return esc(A.offerSay(v, o, R.me.t)) + '.'; }).join(' ') + (N.length > 2 ? ' And ' + (N.length - 2) + ' more, under ' + (page.wide ? 'My picks' : 'Mine') + '.' : '') + '</span>' + b('ofseen', 'OK', 'sm') + '</div>';
    return h;
  }
  // under my picks: the open ones first, then what became of the last ones
  function offersHtml() {
    var v = R.v, t = R.me.t, L = ofs().filter(function (o) { return o.a === t || o.z === t; }), on = L.filter(ofOn), off = L.filter(function (o) { return !ofOn(o); }).sort(function (x, y) { return y.end - x.end; }).slice(0, 10), over = v.status === 'done';
    if (over && !L.length) return '';
    return '<h3 class="drr-oh" id="dr-ofs" tabindex="-1">Trades</h3>' + (on.length ? '<ul class="drr-q drr-ol">' + on.map(function (o) {
      var mine = o.a === t; return '<li><div class="drr-pl"><b>' + (mine ? 'To ' : '') + esc(tn(mine ? o.z : o.a)) + (mine ? '' : o.re ? ' sent it back, changed' : ' offers') + '</b><span class="drr-bio">' + esc(cap1(A.swapTxt(o, t))) + '</span><span class="drr-bio">' + (o.st === 'yes' ? 'You both agreed. It waits for the commissioner' : mine ? 'No answer yet' : 'Waits for your answer') + '</span></div>' + (o.st === 'yes' ? b('offer:' + o.id, 'Look', 'sm') : mine ? b('ofback:' + o.id, 'Take it back', 'sm') : b('offer:' + o.id, 'Look at it', 'sm primary')) + '</li>';
    }).join('') + '</ul>' : '') + (over ? '' : '<p class="drr-qc">' + b('mkoffer', ui.icon('swap') + 'Offer a trade', 'sm') + ' <span class="small muted">or press a pick on the board</span></p>') +
      (off.length ? '<details class="drr-od"><summary>' + many(off.length, 'offer') + ' that ' + (off.length === 1 ? 'is' : 'are') + ' over</summary><ul class="drr-log">' + off.map(function (o) { return '<li><span class="faint num">' + clockT(o.end) + '</span> ' + esc((o.a === t ? 'To ' : 'From ') + tn(o.a === t ? o.z : o.a) + ', ' + A.swapTxt(o, t)) + '. <b>' + esc(cap1(o.me && o.st === 'back' ? 'you took it back' : o.me && o.st === 'no' ? (o.ctr ? 'you sent it back, changed' : 'you said no') : A.offerWhy(o))) + '.</b></li>'; }).join('') + '</ul></details>' : '') +
      (over ? '' : '<p class="small muted">' + (R.mode === 'practice' ? 'The computer\'s teams say no to every offer. ' : '') + 'For picks of this draft. A trade with players or later drafts\' picks goes through Fantrax' + (R.mode === 'practice' ? '' : cm() ? ': enter this draft\'s picks of it under "Enter a trade of picks" ' + (page.wide ? 'in More' : 'in the menu beside the bell') : ': tell the commissioner, who enters this draft\'s picks here') + '.</p>');
  }
  // what a pick or a skip would end, for the question before it
  function ends(i, skip) {
    var L = R && R.v && R.v.order[i] ? ofs().filter(function (o) { return ofOn(o) && o.g.concat(o.w).some(function (p) { return p.i === i && !(skip && p.x); }); }) : [], o = L[0], t = R && R.me.t; if (!o) return '';
    return lab(i) + (L.length > 1 ? ' is in ' + L.length + ' offers of a trade: they end with it.' : o.a === t || o.z === t ? ' is in ' + (o.st === 'yes' ? 'the trade you and ' + esc(tn(o.a === t ? o.z : o.a)) + ' agreed on' : o.a === t ? 'your offer to ' + esc(tn(o.z)) : esc(U.poss(tn(o.a))) + ' offer to you') + ': it ends with this.' : ' is in a trade two teams agreed on: it ends with this.');
  }
  function pickAt(i) { var v = R.v, x = v.order[i]; return x.x === 1 ? 'skipped, still to be made' : v.turn && v.turn.i === i && v.status === 'live' ? 'on the clock now' : v.status === 'live' ? 'in ' + many(A.until(v, i), 'pick') : ''; }
  function offerView(id) {
    noToast(); var one = function () { return ofs().filter(function (o) { return o.id === id; })[0]; }, o = one(), t = R.me.t; if (!o) { U.toast('That offer isn\'t there any more'); return; } var mine = o.a === t, other = tn(mine ? o.z : o.a), o0 = o.re && ofs().filter(function (y) { return y.id === o.re; })[0];   // (o0: the offer this one answers)
    goAlong('<h2>' + esc(mine ? 'Your offer to ' + other : other + (o.re ? ' sent your offer back, changed' : ' offers you a trade')) + '</h2><div class="drr-go1 drr-ask"></div>', function () {
      var y = one(), side = function (l, L) { return '<div><h3>' + l + '</h3>' + (L.length ? '<ul>' + L.map(function (p) { var x = R.v.order[p.i], same = x && x.f === p.f, w = y && ofOn(y) && same ? pickAt(p.i) : ''; return '<li><b class="num">' + p.l + '</b> ' + [same && x.f !== (l === 'You give' ? t : mine ? o.z : o.a) && ofOn(y) ? 'from ' + esc(tn(x.f)) : '', w].filter(Boolean).join(', ') + '</li>'; }).join('') + '</ul>' : '<p>No pick</p>') + '</div>'; };
      if (y) o = y; var on = y && ofOn(y), c = on ? onClock(o.g.concat(o.w)) : '', pro = on && o.st === 'open' && !mine && ofs().filter(function (z) { return z.id !== id && z.st === 'yes' && z.g.concat(z.w).some(function (p) { return o.g.concat(o.w).some(function (q) { return q.i === p.i; }); }); })[0], stop = pro || !A.offerOk(R.v) && R.v.paused;
      return '<div class="drr-of">' + side('You give', mine ? o.g : o.w) + side('You get', mine ? o.w : o.g) + '</div>' + (o.x ? '<p class="drr-ox">' + esc(o.x) + '</p>' : '') + (o0 && on ? '<p class="small muted">' + (mine ? 'They had offered ' : 'You had offered ') + esc(A.swapTxt(o0, t)) + '.</p>' : '') +
        (!on ? '<p role="alert"><b>The offer is over: ' + esc(y ? A.offerWhy(y) : 'it is no longer open') + '.</b></p><div class="controls u-mb0">' + a1('close', 'Close') + '</div>' :
          o.st === 'yes' ? '<p>You both agreed. It waits for the commissioner, and the picks stay where they are until then.</p><div class="controls u-mb0">' + a1('close', 'Close') + '</div>' :
            (c ? '<p class="warn">' + c + '</p>' : '') + (mine ? '<p>No answer yet.</p><div class="controls u-mb0">' + a1('back', 'Take it back') + '</div>' :
              '<p class="small muted">' + (A.offerOk(R.v) ? 'After a yes the commissioner enters the trade. Until then your picks are promised, and you can\'t take the yes back.' : 'A yes is the trade: it counts at once, and only the commissioner can take it back.') + '</p>' + (stop ? '<p class="warn">' + (pro ? 'One of these picks is in another trade that waits for the commissioner. You can say yes when that is answered.' : 'The draft is paused: you can say yes when it goes on.') + '</p>' : '') + '<div class="controls u-mb0">' + a1('yes', 'Yes, trade', 'primary', stop) + a1('change', 'Change it and send back') + a1('no', 'No') + a1('close', 'Decide later', 'ghost') + '</div>'));
    }, function (k) {
      ui.closeModal(); if (k === 'yes') send({ type: 'offer.yes', id: id }).then(function (ok) { if (ok) U.toast(A.offerOk(R.v) ? 'You said yes. The commissioner enters the trade' : 'You said yes: the trade is made', 6000); }); else if (k === 'no') send({ type: 'offer.no', id: id }).then(function (ok) { if (ok) U.toast('You said no'); }); else if (k === 'back') act('ofback', id); else if (k === 'change') setTimeout(function () { offerBox(o.a, { re: o }); }, 30);
    });
  }
  // a pick pressed on the board: in a trade that waits for the commissioner already, that one; else a new offer with it
  function offerPick(i) { var o = ofs().filter(function (y) { return y.st === 'yes' && (y.a === R.me.t || y.z === R.me.t) && y.g.concat(y.w).some(function (p) { return p.i === i; }); })[0], x = R.v.order[i]; if (o) offerView(o.id); else offerBox(x.t === R.me.t ? '' : x.t, { i: i }); }
  // pre: what stands in it at first. i: a pick; re: the other team's offer, to send back changed. Sending that is one move (offer.counter), which ends theirs
  function offerBox(to, pre) {
    noToast(); var t = R.me.t, z = to || '', on = {}, miss = [], key = function (x) { return x.r + ' ' + x.f; }, busy = 0, re = pre && pre.re, over1 = '', left = '', set = function (L) { return L.join(); };
    if (pre) (re ? re.g.concat(re.w).map(function (p) { return p.i; }) : [pre.i]).forEach(function (i) { var x = R.v.order[i]; if (x) on[key(x)] = re && re.g.some(function (p) { return p.i === i; }) ? z : re ? t : x.t; });
    var open = function (s) { var L = []; if (s) R.v.order.forEach(function (x, i) { if (x.t === s && !x.p && x.x !== 2) L.push(i); }); return L; }, given = {};
    var ticked = function (s) { return open(s).filter(function (i) { return on[key(R.v.order[i])] === s; }); }, L1 = function (L) { return L.map(function (i) { return { l: lab(i) }; }); };
    var side = function (s, l) { var L = open(s); return '<fieldset><legend>' + l + '</legend>' + (!s ? '<p class="small muted">Pick a team first.</p>' : !L.length ? '<p class="small muted">No picks left.</p>' : L.map(function (i) { var x = R.v.order[i], k = key(x), no = given[k]; return '<label class="tog"><input type="checkbox" data-a="p:' + esc(k) + '"' + (on[k] === s ? ' checked' : '') + (no ? ' disabled' : '') + '><span><b class="num">' + lab(i) + '</b> <span class="muted">' + [x.f !== s ? 'from ' + esc(tn(x.f)) : '', no ? 'in a trade that waits for the commissioner' : pickAt(i)].filter(Boolean).join(', ') + '</span></span></label>'; }).join('')) + '</fieldset>'; };
    var m = goAlong('<h2>' + (re ? 'Change it and send it back' : 'Offer a trade') + '</h2>' + (re ? '<p>To ' + U.teamChip(z, { b: 1 }) + (re.x ? ' <span class="muted">They wrote: ' + esc(re.x) + '</span>' : '') + '</p>' : '<label>With ' + teamPick('dr-oz', z, 'Pick a team').replace(new RegExp('<option value="' + t + '".*?</option>'), '').replace('aria-label="Team"', 'aria-label="With"') + '</label>') + '<div class="drr-go1 drr-ask"></div><label class="drr-oy">A line with it <input type="text" id="dr-ox" maxlength="200" autocomplete="off" placeholder="You can leave this empty"></label><div id="dr-od"></div>', function () {
      var v = R.v; given = {}; ofs().forEach(function (o) { if (o.st === 'yes') (o.a === t ? o.g : o.z === t ? o.w : []).forEach(function (p) { given[key(v.order[p.i])] = 1; }); });
      if (re && !busy) { var q = ofs().filter(function (o) { return o.id === re.id; })[0]; if (!q || q.st !== 'open') { over1 = q ? A.offerWhy(q) : 'it is no longer open'; re = null; } }   // (theirs is over: this is an offer like any other then)
      // (a pick that was ticked and is gone since)
      v.order.forEach(function (x) { var k = key(x); if (on[k] && (x.t !== on[k] || x.p || x.x === 2 || on[k] === t && given[k])) { miss.push(A.lab(v, v.order.indexOf(x)) + (x.p ? ' was made' : x.x === 2 ? ' was given up' : x.t !== on[k] ? ' was traded' : ' is in another trade')); delete on[k]; } });
      if (!left && re && !busy && !m) { left = miss.join(', ') || ' '; miss = []; } setTimeout(foot, 0); return '<div class="dd-tr drr-ot drr-tk">' + side(t, 'You give') + side(z, 'You get') + '</div>';
    }, function (k) { if (k === 'send') go(); else ui.closeModal(); });
    function foot() {
      var d = U.qs('#dr-od', m), v = R && R.v; if (!d || !v) return; var g = ticked(t), w = z ? ticked(z) : [], c = onClock(g.concat(w).map(function (i) { return { i: i }; })), n = g.length + w.length, done = v.status === 'done', same = re && set(g) === set(re.w.map(function (p) { return p.i; })) && set(w) === set(re.g.map(function (p) { return p.i; }));
      var h = (miss.length ? '<p class="warn small" role="alert">' + esc(miss.join(', ')) + ' meanwhile: not in the offer any more.</p>' : '') + (left.trim() ? '<p class="warn small">' + esc(left) + ': left out.</p>' : '') + (over1 ? '<p class="warn small" role="alert">Their offer is over: ' + esc(over1) + '. You can still send this as an offer of your own.</p>' : '') + '<p role="status"><b>' + (done ? 'The draft is over.' : !z || !n ? 'Tick the picks that change hands.' : (g.length ? 'You give ' + A.picksTxt(L1(g)) : 'You give no pick') + (w.length ? ', and get ' + A.picksTxt(L1(w)) : ', and get no pick') + '.') + '</b>' + (same && !done ? ' That is what they offered: change a pick, or say yes to it.' : c ? ' ' + c : '') + '</p>' +
        '<p class="small muted">' + (z && botT(z) ? 'The computer plays for this team, and it says no to every offer.' : 'Only the other team sees it. ' + (re ? 'Their offer is over when you send this one. ' : '') + (A.offerOk(v) ? 'After its yes the commissioner enters the trade.' : 'Its yes is the trade.') + ' You can take it back until it answers, and it ends by itself when one of the picks is made, skipped or traded.') + '</p><div class="controls u-mb0">' + a1('send', busy ? 'Sending' : re ? 'Send it back' : 'Send the offer', 'primary', !z || !n || done || busy || same) + a1('close', 'Not now', 'ghost') + '</div>';
      if (d.dataset.was !== h) { var f = document.activeElement, k = f && d.contains(f) ? f.dataset.a : ''; d.dataset.was = h; d.innerHTML = h; if (k) { f = U.qs('[data-a="' + k + '"]', d); if (f && !f.disabled) f.focus(); } }
    }
    function go() {
      var v = R.v, P = function (L) { return L.map(function (i) { return [i, v.order[i].f]; }); }, r = R, u = r.unsure ? r.unsure.length : 0, who1 = tn(z); busy = 1; miss = []; foot();
      send(Object.assign(re ? { type: 'offer.counter', id: re.id } : { type: 'offer' }, { to: z, give: P(ticked(t)), want: P(ticked(z)), text: U.qs('#dr-ox', m).value })).then(function (ok) { busy = 0; if (R !== r) return; if (ok || r.unsure && r.unsure.length > u) { if (going && going.box.isConnected) ui.closeModal(); if (ok) U.toast('Sent to ' + who1 + '. It stands under ' + (page.wide ? 'My picks' : 'Mine') + ' until they answer', 6000); } else { if (going) goingNow(); foot(); } });
    }
    m.onchange = function (e) { var y = e.target, k = y.dataset.a || ''; miss = []; if (y.id === 'dr-oz') { if (z) Object.keys(on).forEach(function (q) { if (on[q] === z) delete on[q]; }); z = y.value; } else if (/^p:/.test(k)) { if (y.checked) on[k.slice(2)] = y.closest('fieldset').previousElementSibling ? z : t; else delete on[k.slice(2)]; } else return; going.now(); foot(); };
    foot(); if (!z) setTimeout(function () { var y = U.qs('#dr-oz', m); if (y) y.focus(); }, 40);   // (a pick of mine that was pressed: which team is what is missing)
  }
  // the results: in the order they are typed in on Fantrax, and everything as files
  function resultsBox() {
    var v = R.v, L = A.typeRows(v), open = v.order.map(function (x, i) { return x.p ? '' : lab(i) + ' ' + tn(x.t) + (x.x === 2 ? ' (given up)' : ''); }).filter(Boolean), y = v.settings.year, deals = R.log.filter(function (e) { return e.k === 'trade' && !e.u; }).length, m = ui.modal('<h2>Results</h2>' + (L.length < 2 ? '<p class="muted">No pick is made yet.</p>' :
      '<p>Round, pick, team, player: the order Fantrax wants them typed in.</p><div class="controls"><button type="button" class="btn primary" data-a="copy">Copy</button><button type="button" class="btn" data-a="file">' + ui.icon('download') + 'Save as a file</button></div><div class="drr-res"><table><thead><tr>' + L[0].map(function (x) { return '<th scope="col">' + x + '</th>'; }).join('') + '</tr></thead><tbody>' + L.slice(1).map(function (x) { return '<tr><td class="num">' + x[0] + '</td><td class="num">' + x[1] + '</td><td>' + esc(x[2]) + '</td><td>' + esc(x[3]) + '</td></tr>'; }).join('') + '</tbody></table></div>') +
      (open.length && L.length > 1 ? '<p class="small muted">' + (open.length > 6 ? many(open.length, 'pick') + ' not made yet.' : 'Not made: ' + esc(open.join(', ')) + '.') + '</p>' : '') + (deals ? '<p class="small muted">' + many(deals, 'trade') + ' of picks ' + (deals === 1 ? 'was' : 'were') + ' made in this room. The room tells Fantrax nothing: ' + (deals === 1 ? 'it is' : 'they are') + ' in the history, with the teams and the picks.</p>' : '') + '<h3>Other ways to take it along</h3><div class="controls u-mb0">' + (L.length > 1 ? '<button type="button" class="btn sm" data-a="chat">Copy as text for the chat</button><button type="button" class="btn sm" data-a="csv">File with position, club and trades</button>' : '') + '<button type="button" class="btn sm" data-a="hist">History as a file</button></div>');
    m.onclick = function (e) {
      var a = e.target.closest('[data-a]'); if (!a) return; a = a.dataset.a;
      if (a === 'copy') U.copy(L.map(function (x) { return x.join('\t'); }).join('\n'), 'Copied: ' + many(L.length - 1, 'pick')); else if (a === 'file') U.download('draft-' + y + '-fantrax.csv', A.toCsv(L), 'text/csv'); else if (a === 'chat') U.copy(text(), 'Copied: every pick as text');
      else if (a === 'csv') U.download('draft-' + y + '.csv', A.resultsCsv(v), 'text/csv'); else U.download('draft-' + y + '-history.csv', A.historyCsv({ order: v.order, teams: v.teams, log: R.log }), 'text/csv');
    };
  }
  // what one team is sent: the link, and its own password (never the list with everybody's)
  function invite(url, draft, name, pw) { return draft + '\n' + location.href.replace(/#.*$/, '') + U.hash('draft-room', null, { server: url }) + '\n\n' + name + '\nPassword: ' + pw; }
  // the commissioner: who is here, who hears that it's up with the page closed, and a new password for somebody who lost theirs
  function teamsBox() {
    var m = ui.modal('<h2>Teams and passwords</h2><div id="dr-tm"><p class="muted">Asking the server…</p></div>'), box = U.qs('#dr-tm', m), nw = {}, both = R.v.same;
    var draw = function () { return call('GET', '/api/devices').then(function (j) {
      if (!box.isConnected) return; if (!j.ok) { box.innerHTML = '<p class="bad">' + esc(j.err) + '</p>'; return; }
      var by = (j.alerts || {}).by || {}, can = j.alerts && (j.alerts.web || j.alerts.mail), here = 0, deaf = 0, L = R.v.teams.map(function (x) {
        var D = (j.devices || []).filter(function (d) { return d.t === x.t; }), live = D.some(function (d) { return d.live; }), a = by[x.t], used = D.reduce(function (n, d) { return Math.max(n, d.used || 0); }, 0); here += live ? 1 : 0; deaf += a ? 0 : 1;
        return '<li>' + U.teamBadge(x.t, 'sm') + '<div class="drr-pl"><b>' + esc(x.name) + '</b><span class="drr-bio">' + (live ? '<span class="good">here now</span>' : used ? 'last here ' + clockT(used) : 'not signed in' + (D.length ? '' : ' yet')) + (can ? ' · ' + (a ? 'gets ' + [a.web ? 'a notification' : '', a.mail ? 'an email' : ''].filter(Boolean).join(' and ') : 'no message when it\'s up') : '') + '</span>' +
          (nw[x.t] ? '<span class="drr-newpw">New password: <b class="num">' + esc(nw[x.t]) + '</b> <button type="button" class="btn sm" data-c="' + esc(x.t) + '">Copy, with the link</button></span>' : '') + '</div><button type="button" class="btn sm" data-t="' + esc(x.t) + '">New password</button></li>';
      }).join('');
      box.innerHTML = '<p>' + here + ' of ' + R.v.teams.length + ' are here now.' + (can ? deaf ? ' ' + many(deaf, 'team') + ' won\'t hear with the page closed that ' + (deaf === 1 ? 'it is' : 'they are') + ' up: only the team can switch that on, with the bell in the room.' : ' Every team hears it when it\'s up.' : ' This server sends no messages, so a team has to keep the page open (docs/wip/DRAFT_ROOM.md).') + '</p><ul class="drr-q">' + L + '</ul>' + (both ? '<p class="small muted">The passwords came from the auction. A new one counts here only: the auction keeps the one it has.</p>' : '');
    }); }; draw();
    m.onclick = function (e) {
      var c = e.target.closest('[data-c]'), t = e.target.closest('[data-t]'); if (c) { U.copy(invite(R.conn.url, R.v.settings.name, tn(c.dataset.c), nw[c.dataset.c]), 'Copied, to send to ' + tn(c.dataset.c)); return; } if (!t) return; t = t.dataset.t;
      ui.ask('A new password for ' + tn(t) + '? The old one stops working' + (both ? ' in this draft' : '') + ', and its devices are signed out.', 'Make a new one').then(function (y) { return y && call('POST', '/api/team-password', { team: t }); }).then(function (j) { if (!j) return; if (j.ok) { nw[t] = j.password; draw(); } else U.toast(j.http ? j.err : 'No answer from the draft\'s server. The new password may be made already, and then the old one doesn\'t work any more: make another one, so that you see it', j.http ? 6000 : 9000); });
    };
  }
  // what the room refused, for "I did pick in time"
  var TRIED = { pick: 'Pick', skip: 'Let others go first', undo: 'Take a pick back', 'cm.pick': 'Enter a pick', 'cm.clear': 'Take a pick off', 'cm.skip': 'Skip a team', 'cm.trade': 'Trade picks', 'cm.offer': 'Answer a trade', 'cm.undo': 'Take the last change back', 'cm.order': 'Change the order', 'cm.settings': 'Change the rules' };
  function refusedBox() {
    var m = ui.modal('<h2>Refused moves</h2><p class="small muted">What somebody tried and the room said no to, newest first, with the reason they were given.</p><div id="dr-ref"><p class="muted">Asking the server…</p></div>');
    call('GET', '/api/refused').then(function (j) {
      var box = U.qs('#dr-ref', m), L = j.refused || []; if (!box) return;
      box.innerHTML = !j.ok ? '<p class="bad">' + esc(j.err) + '</p>' : !L.length ? '<p>Nothing so far.</p>' : '<ol class="drr-log">' + L.map(function (x) { return '<li><span class="faint num">' + clockT(x.at) + '</span> <b>' + (x.t ? esc(tn(x.t)) : 'Commissioner') + '</b> · ' + esc(TRIED[x.type] || 'Something else') + (x.i !== undefined && R.v.order[x.i] ? ' ' + lab(x.i) : '') + (x.name ? ', ' + esc(x.name) : '') + '<span class="drr-bio">' + esc(x.err) + '</span></li>'; }).join('') + '</ol>';
    });
  }
  // the list of players as this site has it now, for one that has been open for weeks (the picks stay, the queues follow their players)
  function poolBox() {
    var v = R.v, L = players(), g = A.gone(v), key = function (p) { return A.nameKey(p.n); }, was = {}, now1 = {}, went = {}; Object.keys(g).forEach(function (id) { went[A.nameKey(v.order[g[id]].n)] = 1; });
    A.left(v).forEach(function (p) { was[key(p)] = p.n; }); L.forEach(function (p) { if (!went[key(p)]) now1[key(p)] = p.n; });
    var diff = function (a, z) { return Object.keys(a).filter(function (k) { return !z[k]; }).map(function (k) { return a[k]; }); }, neu = diff(now1, was), off = diff(was, now1), names = function (x) { return esc(x.slice(0, 12).join(', ')) + (x.length > 12 ? ' and ' + (x.length - 12) + ' more' : ''); };
    var m = ui.modal('<h2>The list of players</h2><p>The draft\'s list is from ' + esc(v.asof ? U.date(new Date(v.asof + 'T12:00:00Z')) : 'its start') + '. This site\'s is from ' + esc(U.date(new Date(String(DP.meta.built || '').slice(0, 10) + 'T12:00:00Z'))) + ': ' + many(L.length, 'player') + ', with today\'s stats.</p>' + (neu.length ? '<p><b>New:</b> ' + names(neu) + '.</p>' : '') + (off.length ? '<p><b>Not on it any more</b> (on a Fantrax roster now, or off the lists): ' + names(off) + '.</p>' : '') + (!neu.length && !off.length ? '<p>The same players.</p>' : '') + '<p class="small muted">Picks already made stay. A queue keeps every player who is on the new list.</p><div class="controls u-mb0"><button type="button" class="btn primary" id="dr-do">Use this site\'s list</button></div>');
    U.qs('#dr-do', m).onclick = function () { ui.closeModal(); send({ type: 'cm.pool', pool: L, asof: String(DP.meta.built || '').slice(0, 10), held: held() }).then(function (ok) { if (ok) U.toast('The list is up to date'); }); };
  }
  // a manager who is the commissioner as well: both on one device, with the commissioner's password
  function elevateBox() {
    var m = ui.modal('<h2>I run this draft too</h2><form class="drr-form" id="dr-ef"><label>The commissioner\'s password <input type="password" id="dr-ep" autocomplete="off"></label><button class="btn primary">Turn it on here</button><p class="small muted">This device keeps its team, and gets the commissioner\'s buttons as well.</p><p class="bad small" id="dr-ee" role="alert"></p></form>');
    U.qs('#dr-ef', m).addEventListener('submit', function (e) { e.preventDefault(); var r = R; call('POST', '/api/elevate', { password: U.qs('#dr-ep', m).value }).then(function (j) { if (R !== r) return; if (!j.ok) { var x = U.qs('#dr-ee', m); if (x) x.textContent = j.err; return; } r.me = r.conn.me = j.me; U.store.set(CK, r.conn); ui.closeModal(); U.toast('The commissioner\'s buttons are ' + (page.wide ? 'under More' : 'in the menu beside the bell')); changed(); }); });
  }
  function pwBox() {
    var c = !R.me.t, m = ui.modal('<h2>Change ' + (c ? 'the commissioner' : 'my') + ' password</h2>' + (R.v.same ? '<p class="small muted">It changes for this draft only: the auction keeps the password it has.</p>' : '') + '<form class="drr-form" id="dr-pf"><label>The one you have now <input type="password" id="dr-p0" autocomplete="current-password"></label><label>The new one <input type="password" id="dr-p1" autocomplete="new-password" minlength="' + (c ? 8 : 6) + '"><span class="small muted">' + (c ? 8 : 6) + ' characters or more</span></label><button class="btn primary">Change it</button><p class="small muted">Your other devices are signed out of the draft.</p><p class="bad small" id="dr-pe" role="alert"></p></form>');
    U.qs('#dr-pf', m).addEventListener('submit', function (e) { e.preventDefault(); call('POST', c ? '/api/commish-password' : '/api/password', { old: U.qs('#dr-p0', m).value, password: U.qs('#dr-p1', m).value, others: true }).then(function (j) { if (!j.ok) { var x = U.qs('#dr-pe', m); if (x) x.textContent = j.http === 0 ? 'No answer from the draft. The password may be changed already: if the old one is refused now, it is' : j.err; return; } ui.closeModal(); U.toast('Your password is changed' + (j.mailOff ? '. Set your email up again with the bell' : ''), 6000); }); });
  }
  function text() { return A.resultsRows(R.v).slice(1).filter(function (x) { return x[5]; }).map(function (x) { return x[0] + ' ' + x[3] + ': ' + x[5] + ' (' + x[6] + (x[7] ? ', ' + x[7] : '') + ')'; }).join('\n'); }

  // ------------------------------------------------------------------ what a press does
  function act(k, arg) {
    var v = R && R.v, u = v && v.last;
    switch (k) {
      case 'who': return who(arg); case 'star': return star(arg); case 'cell': return cell(+arg);
      case 'pick': return pick({ pid: arg }, (v.pool[arg] || {}).n, place());
      case 'add': return pick({ name: typedName(), g: arg }, typedName(), place());
      case 'sort': if (look.sort === arg) look.desc = look.desc ? 0 : 1; else { look.sort = arg; look.desc = SORT[arg][1]; if (look.pos === 'G' && arg === 's2') look.desc = 0; } return page.draw();
      case 'pos': look.pos = arg; look.n = 40; return page.draw(); case 'more': look.n += 40; return page.draw();
      case 'mid': look.mid = arg; return page.draw(); case 'side': look.side = arg; return page.draw(); case 'ph': look.ph = arg; return page.draw();
      case 'up': case 'dn': return void send({ type: 'queue', op: 'move', pid: arg, to: v.my.l.indexOf(arg) + (k === 'up' ? -1 : 1) });
      case 'for': look.to = +arg; look.was = ''; look.mid = ''; look.ph = 'players'; return changed(); case 'back': look.to = null; return changed();
      case 'later': return void ui.ask('Let the others go first? The next team is up now. ' + lab(v.turn.i) + ' stays yours: you can make it at any moment.' + (ends(v.turn.i, 1) ? ' ' + ends(v.turn.i, 1) : ''), 'Let them go first').then(function (y) { if (y && R) send({ type: 'skip', i: v.turn.i }); });   // (the pick that was asked about: the next one can be the same team's)
      case 'hurry': return hurry(); 
      case 'start': var o1 = v.order[0]; return void ui.ask('Start the draft? ' + tn(o1.t) + ' is on the clock with ' + lab(0) + ' then' + (v.settings.clock ? ', with ' + A.secsTxt(v.settings.clock) + ' for each pick' : ', with no time limit') + '. It can be paused, and ended, but not put back to before the start.', 'Start it').then(function (y) { if (y && R) send({ type: 'cm.start' }); });
       case 'pause': return void (R.mode === 'practice' ? Promise.resolve('') : ui.ask('Pause the draft? Nobody can pick until you let it go on.', 'Pause', { input: '', label: 'Why, or until when? Everybody reads it (you can leave it empty)' })).then(function (y) { if (typeof y === 'string') send({ type: 'cm.pause', why: y.trim() || undefined }); }); case 'resume': return void send({ type: 'cm.resume' });
      case 'mineback': return !u || u.t !== R.me.t ? undefined : void ui.ask('Take ' + v.order[u.i].n + ' back? ' + lab(u.i) + ' is yours to make again, and the draft waits for you.' + (v.my && v.my.on && !v.order[u.i].late ? ' Your queue stops picking by itself, or it would take the same player again: switch it back on when you are ready.' : ''), 'Take it back').then(function (y) { if (y) send({ type: 'undo', s: u.s }); });
      case 'undo': return !u ? U.toast('There is nothing to take back') : void ui.ask('Take back the last change? ' + lastTxt() + ' (An older pick: press it on the board.)', 'Take it back').then(function (y) { if (y) send({ type: 'cm.undo', s: u.s }); });
      case 'skip': return void ui.ask('Skip ' + tn(v.turn.t) + '? The next team is up. The skipped one can still make this pick at any moment.' + (ends(v.turn.i, 1) ? ' ' + ends(v.turn.i, 1) : ''), 'Skip them').then(function (y) { if (y) send({ type: 'cm.skip', i: v.turn.i }); });
      case 'trade': return tradeBox(); case 'mkoffer': return offerBox(arg); case 'offer': return offerView(arg); case 'offers': if (page.wide) look.side = 'mine'; else look.ph = 'queue'; page.draw(); return void setTimeout(function () { var h = U.qs('#dr-ofs', page.el); if (h) { h.scrollIntoView({ block: 'center' }); h.focus({ preventScroll: true }); } }, 40);
      case 'ofback': return void send({ type: 'offer.back', id: arg }).then(function (ok) { if (ok) U.toast('You took the offer back'); }); case 'deal': return void send({ type: 'cm.offer', id: arg, ok: 1 }).then(function (ok) { if (ok) U.toast('The trade is entered: it is in the history'); });
      case 'nodeal': return void ui.ask('Say no to this trade? Both teams are told, and their picks stay where they are.', 'Say no').then(function (y) { if (y && R) send({ type: 'cm.offer', id: arg, ok: 0 }); }); case 'ofseen': offersSeen(); return page.draw();
      case 'cmp': return compare(arg); case 'cmpq': look.cmp = v.my.l.filter(function (id) { return v.pool[id]; }).slice(0, 3); return compareBox(); case 'order': return orderBox(); case 'rules': return rulesBox(); case 'teams': return teamsBox(); case 'refused': return refusedBox(); case 'mypw': return pwBox(); case 'results': return resultsBox(); case 'bell': return DP.draftBell.box(); case 'nobell': return DP.draftBell.nope();
      case 'end': return void ui.ask('End the draft? ' + many(v.order.filter(function (x) { return !x.p && x.x !== 2; }).length, 'pick is', 'picks are') + ' not made yet, and stay open on the board. It can be opened again.', 'End it', { careful: true }).then(function (y) { if (y) send({ type: 'cm.end' }); }); case 'reopen': return void send({ type: 'cm.reopen' });
      case 'seen': R.since = null; visited(); return page.draw(); case 'note': R.notes.splice(+arg, 1); return page.draw(); case 'pool': return poolBox(); case 'elevate': return elevateBox();
      case 'over': return void ui.ask('Start the try-out over? Every pick is gone and the draft waits to be started. The teams keep their passwords.', 'Start it over', { careful: true }).then(function (y) { if (y) call('POST', '/api/test-reset', {}).then(function (j) { U.toast(j.ok ? 'Started over: start it when everybody is ready' : j.http ? j.err || 'That didn\'t work' : 'No answer from the draft\'s server, so it may have started over already. This page shows it if it has', 6000); }); });
      case 'again': endPractice(); DP.render(); return window.scrollTo(0, 0);
      case 'leave': return void ui.ask('End this practice? Its picks are gone.', 'End it').then(function (y) { if (y) act('again'); });
      case 'out': return void ui.ask('Sign out of the draft on this device? You need your password to come back.', 'Sign out', { careful: true }).then(function (y) { if (y) { call('POST', '/api/logout', {}); signedOut('Signed out.', 1); } });
      case 'tvlink': return void call('POST', '/api/watch-link', {}).then(function (j) { if (j.key) U.copy(location.href.replace(/#.*$/, '') + U.hash('draft-room', null, { server: R.conn.url, watch: j.key, v: 'tv' }), 'Copied: a link for a TV or a guest. Whoever has it can watch, nothing else'); else U.toast(j.err || 'That didn\'t work', 6000); });
      default:
    }
  }
  function lastTxt() { var u = R.v.last, e = u && R.log.filter(function (x) { return x.s === u.s; })[0]; return e ? backT(A.sayLog(R.v, e)) + '.' : ''; }
  function menuHtml() {
    var v = R.v, live = v.status === 'live', i = function (a, l) { return '<button type="button" data-dr="' + a + '">' + l + '</button>'; }, tv = '#/draft-room?v=tv', prac = R.mode === 'practice', out = '<a href="#/draft?tab=day">To the Draft Center</a>';
    return '<summary class="btn sm"' + (page.wide ? '>' + ui.icon('menu') + 'More' : ' aria-label="More" title="More">' + ui.icon('menu')) + '</summary><div class="drr-mp"><a href="' + tv + '" target="_blank" rel="noopener">Board for a TV (new window)</a>' + i('results', 'Results and files') + (R.me.t && v.status !== 'done' ? i('mkoffer', 'Offer a trade of picks') : '') +
      (prac ? '<h3>Practice</h3>' + i('leave', 'End this practice or start over') + out : '') +   // (first: below the commissioner's list it was under the edge of a phone)
      (cm() ? '<h3>' + (prac ? 'What the commissioner can do' : 'Commissioner') + '</h3>' + (live ? v.paused ? i('resume', 'Go on') : i('pause', 'Pause') : '') + (v.last ? i('undo', 'Take back the last change') : '') + (live && v.turn && v.order[v.turn.i].x !== 1 ? i('skip', 'Skip the team on the clock') : '') + (v.status !== 'done' ? i('trade', 'Enter a trade of picks') : '') + (v.order.some(function (x) { return x.p; }) || v.status === 'done' ? '' : i('order', 'Change the order')) + (!prac && v.status !== 'done' ? i('pool', 'Bring the list of players up to date') : '') + i('rules', 'Time per pick and rules') + (prac ? '' : i('teams', 'Teams and passwords') + i('refused', 'Refused moves') + i('tvlink', 'A link to watch only (TV, guests)')) + (live ? i('end', 'End the draft') : '') + (v.status === 'done' && v.order.some(function (x) { return !x.p && x.x !== 2; }) ? i('reopen', 'Open the draft again') : '') + (!prac && v.settings.test && v.status !== 'setup' ? i('over', 'Start the try-out over') : '') + '<p class="small muted">Any pick on the board can be pressed: enter it, change it, trade it.</p>' : '') +
      (prac ? '' : '<h3>This device</h3>' + (R.me.t && !cm() ? i('elevate', 'I run this draft too') : '') + (R.me.t || cm() ? i('mypw', 'Change my password') : '') + i('out', 'Sign out') + out + (cm() && !R.me.t ? '<p class="small muted">You have a team too? Sign out, sign in as your team, then press "I run this draft too" here: both in one.</p>' : '')) + '</div>';
  }

  document.addEventListener('keydown', function (e) {
    var d = e.key === 'Escape' && shown() && !U.qs('#modal-bg.open') && U.qs('#dr-menu', page.el); if (d && d.open) { d.open = false; U.qs('summary', d).focus(); page.draw(); }
  });

  // ------------------------------------------------------------------ the room on the screen
  var entered = null;
  function room(el, q) {
    var tv = q.v === 'tv', wide = wideNow(), was = {};
    page = { el: el, wide: wide, tv: tv, follow: tv && R.mode === 'practice' }; document.body.classList.toggle('inroom', wide && !tv); document.body.classList.toggle('bdalone', tv);
    var tag = '<span id="dr-tag" class="drr-tag" hidden></span>';
    if (tv) el.innerHTML = '<h1 class="sr-only">Draft room, board for a TV</h1><div class="drr-tv" data-moving><div id="dr-top"></div><div id="dr-next"></div><div id="dr-mid"></div><a class="btn sm drr-x" href="#/draft-room">Back to the room</a></div>';
    else {
      var find = '<div class="drr-find" id="dr-findrow"><input type="search" id="dr-find" placeholder="' + (wide ? 'Find a player, team, league or country' : 'Find a player, team or country') + '" aria-label="Find a player" autocomplete="off" enterkeyhint="search"><div id="dr-pos"></div></div>', more = '<div id="dr-bl"></div><details class="drr-menu" id="dr-menu"></details>';
      el.innerHTML = '<h1 class="' + (wide ? 'sr-only' : 'drr-h1') + '">Draft room' + (wide ? '' : ' ' + tag) + '</h1>' + (wide ?
        '<div class="adr drr" data-moving><div class="drr-bar"><div id="dr-top"></div>' + tag + '<div id="dr-view"></div>' + more + '</div><div id="dr-next"></div><div id="dr-note"></div><div class="adr-body"><div class="adr-cols"><section class="adr-mid drr-mid" aria-label="Players or board">' + find + '<div class="drr-scroll" id="dr-mid" tabindex="-1"></div></section><aside class="adr-col drr-side" aria-label="My queue, my picks, history"><div class="adr-ah" id="dr-tabs"></div><div class="adr-ps"><div class="adr-p" id="dr-side"></div></div></aside></div></div></div>' :
        '<div class="drr drr-ph" data-moving><div class="drr-stick"><div id="dr-top"></div><div id="dr-next"></div></div><div id="dr-note"></div><div class="drr-row"><div id="dr-view"></div>' + more + '</div>' + find + '<div id="dr-mid"></div></div>');
    }
    if (!wide && !tv && entered !== R) window.scrollTo(0, 0); entered = R;   // (from the form of the way in, further down the page)
    var $ = function (id) { return U.qs('#' + id, el); }, put = function (id, h) { var x = $(id); if (x && was[id] !== h) { was[id] = h; x.innerHTML = h; return true; } return false; };
    var seg = function (act, L, cur, label) { return '<div class="seg" role="group" aria-label="' + label + '">' + L.map(function (x) { return '<button type="button" data-dr="' + act + ':' + x[0] + '" aria-pressed="' + (cur === x[0]) + '" class="' + (cur === x[0] ? 'on' : '') + '"' + (x[2] ? ' aria-label="' + x[2] + '"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div>'; };
    // (with large text the four don't fit: the one that is on is scrolled to, or half a word of it stood at the edge)
    function bring(x) { var y = x && U.qs('.on', x); if (y && x.scrollWidth > x.clientWidth + 1) x.scrollLeft = y.getBoundingClientRect().left - x.getBoundingClientRect().left + x.scrollLeft - (x.clientWidth - y.offsetWidth) / 2; }
    function parts() {
      var v = R.v, kind = R.mode === 'practice' ? 'Practice' : v && v.settings.test ? 'Try-out' : ''; if (!tv) { $('dr-menu').hidden = !v; put('dr-tag', kind && '<span class="badge info">' + kind + '</span>'); $('dr-tag').hidden = !kind; }
      if (!v) {
        if (!tv) $('dr-findrow').hidden = true;
        put('dr-top', R.said ? '<div class="callout warn drr-note">' + ui.icon('alert') + '<span><b>The draft at ' + esc(R.conn.url.replace(/^https?:\/\//, '')) + ' doesn\'t answer.</b> This page keeps trying. If the league uses another address now, sign out here and open the link the commissioner sent.</span>' + (tv ? '' : b('out', 'Sign out', 'sm')) + '</div>' : '<div class="drr-now"><p class="muted">Connecting to the draft…</p></div>'); return;
      }
      if (page.done !== v.status) { if (v.status === 'done') { look.mid = 'board'; look.ph = 'board'; } page.done = v.status; }
      var qn = v.my ? v.my.l.length : 0, own = function (x) { return R.me.t || x[0] !== 'queue' && x[0] !== 'mine'; }, side = own([look.side]) ? look.side : 'log', midv = wide ? look.mid || 'players' : own([look.ph]) ? look.ph : 'players';   // (the commissioner without a team has neither queue nor picks)
      put('dr-top', topHtml() + (wide && !tv ? '' : '<div class="drr-notes">' + stateHtml() + '</div>')); put('dr-next', nextHtml());
      if (tv) { put('dr-mid', boardHtml(true)); return; }
      put('dr-note', (wide ? stateHtml() : '') + offersNote() + sinceHtml() + DP.draftBell.note()); var hears = R.me.t && DP.draftBell.sound() || DP.draftBell.reached(R), of = R.me.t ? 'When it\'s your turn' : 'When a team doesn\'t answer'; put('dr-bl', !R.me.t && !(cm() && R.mode === 'server') ? '' : '<button type="button" class="btn sm ghost drr-bl' + (hears ? ' on' : '') + '" data-dr="bell" aria-label="' + of + ': ' + (hears ? 'you are told' : R.me.t ? 'no sound or message yet' : 'no message yet') + '" title="' + of + '">' + ui.icon('bell') + '</button>');
      if ((wide ? side : midv) === 'log') readIt(); var un = newN(unread());
      var qt = 'My queue' + (qn ? ' <span class="drr-n">' + qn + '</span>' : '');
      put('dr-view', wide ? seg('mid', [['', ui.icon('list') + 'Players'], ['board', ui.icon('table') + 'Board']], look.mid === 'board' ? 'board' : '', 'What stands in the middle') : seg('ph', [['players', 'Players'], ['queue', 'Mine' + (qn ? ' <span class="drr-n">' + qn + '</span>' : ''), 'My queue and my picks'], ['board', 'Board'], ['log', 'History' + un]].filter(own), midv, 'What to show')) && !wide && bring(U.qs('.seg', $('dr-view')));
      if (!$('dr-menu').open) put('dr-menu', menuHtml());
      $('dr-findrow').hidden = midv !== 'players';
      if (midv === 'players') put('dr-pos', seg('pos', [['', 'All'], ['F', 'F', 'Forwards'], ['D', 'D', 'Defense'], ['G', 'G', 'Goalies']], look.pos, 'Which players') + (wide ? '' : '<label class="drr-sort"><span>Sort </span><select id="dr-sort" aria-label="Sort">' + Object.keys(SORT).filter(function (k) { return k !== 'pg' || look.pos !== 'G'; }).map(function (k) { return '<option value="' + k + '"' + (k === look.sort ? ' selected' : '') + '>' + sortName(k) + '</option>'; }).join('') + '</select></label><button type="button" class="btn ghost drr-cb" data-dr="cmp:" aria-label="Compare players side by side" title="Compare">' + ui.icon('compare') + '</button>'));
      if (put('dr-mid', midv === 'players' ? listHtml() : midv === 'board' ? '<div class="drr-bw">' + (wide || !R.me.t || cm() || v.status === 'done' ? '' : '<p class="small muted drr-bh">Press a pick that isn\'t made yet to offer a trade.</p>') + boardHtml() + '</div>' : midv === 'queue' ? (v.status === 'done' ? '' : '<section class="card"><h2>My queue</h2>' + queueHtml() + '</section>') + '<section class="card"><h2>My picks</h2>' + mineHtml() + '</section>' : '<section class="card"><h2>' + (R.mode === 'server' ? 'What happened, and chat' : 'What happened') + '</h2>' + logHtml() + '</section>') && page.midv !== midv) { $('dr-mid').scrollTop = 0; page.midv = midv; }
      if (wide) { put('dr-tabs', '<div class="adr-tabs" role="tablist">' + [['queue', qt], ['mine', 'My picks'], ['log', 'History' + (R.mode === 'server' ? '<span class="drr-hc"> &amp; chat</span>' : '') + un]].filter(own).map(function (x) { return '<button type="button" role="tab" aria-controls="dr-side" aria-selected="' + (side === x[0]) + '" data-dr="side:' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>'); put('dr-side', side === 'queue' ? queueHtml() : side === 'mine' ? mineHtml() : logHtml()); }
    }
    page.draw = function () { if (el.isConnected && page.el === el) DP.keepFocus(el, parts); };
    if (R.was === null) { R.was = undefined; visitAt = 0; } visited(); page.draw();   // (back from another page of the site: a visit too)
    // (the menu ends above the bar at the bottom of a phone)
    if ($('dr-menu')) $('dr-menu').addEventListener('toggle', function () { var m = U.qs('.drr-mp', this), bar = U.qs('#tabbar').getBoundingClientRect(), end = bar.height ? bar.top : window.innerHeight; if (this.open && !wide) noToast(); if (this.open && m) m.style.maxHeight = Math.max(180, end - m.getBoundingClientRect().top - 8) + 'px'; });
    el.addEventListener('click', function (e) { var y = e.target.closest('[data-dr]'), d = $('dr-menu'); if (d && d.open && !e.target.closest('summary')) { d.open = false; if (R && R.v) put('dr-menu', menuHtml()); } if (!y || y.type === 'checkbox' || !R) return; var k = y.dataset.dr, c = k.indexOf(':'); act(c < 0 ? k : k.slice(0, c), c < 0 ? '' : k.slice(c + 1)); });
    el.addEventListener('change', function (e) { if (e.target.dataset.dr === 'auto') auto(e.target); else if (e.target.id === 'dr-sort') { look.sort = e.target.value; look.desc = SORT[look.sort][1]; if (look.pos === 'G' && look.sort === 's2') look.desc = 0; page.draw(); } });
    el.addEventListener('input', function (e) { if (e.target.id === 'dr-find') { look.q = e.target.value; look.n = 40; page.draw(); } });
    el.addEventListener('submit', function (e) { if (e.target.dataset.drchat === undefined) return; e.preventDefault(); var i = U.qs('input', e.target), t = i.value.trim(); if (!t) return; i.value = ''; send({ type: 'chat', text: t }).then(function (ok) { if (!ok && i.isConnected && !i.value) i.value = t; }); });
    // (a phone: the field goes up under the line that says who is on the clock, or the keyboard covers everything it finds)
    if (!wide && !tv) $('dr-find').addEventListener('focus', function () { var f = this; setTimeout(function () { var k = U.qs('.drr-stick', el); if (!k || document.activeElement !== f) return; window.scrollBy({ top: f.getBoundingClientRect().top - k.offsetHeight - (parseFloat(getComputedStyle(k).top) || 0) - 6 }); }, 300); });
    var fi = $('dr-find'); if (fi) { fi.value = look.q; fi.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var f = U.qs('.drr-go, [data-dr^="add:"]', el); if (f && look.q) { e.preventDefault(); f.focus(); } } }); }
    var mq = window.matchMedia('(min-width: 861px)'), flip = function () { if (!el.isConnected) { if (mq.removeEventListener) mq.removeEventListener('change', flip); } else DP.render(); }; if (mq.addEventListener) mq.addEventListener('change', flip);
  }

  // ------------------------------------------------------------------ the way in: practice, or the league's draft
  var door = { why: '', url: '', hello: null, me: '', key: '' };   // (me: the team of the practice that was just ended; key: the setup key that came with the link)
  function doorPage(el, q) {
    page = { el: el, draw: function () {} }; var me = DP.state.team, y = DP.draftDay.year(), url = cleanUrl(q.server) || door.url || U.store.get(UK, '') || '';
    var B = DP.draftDay.board(), L = B.o, gone = B.live && DP.draftDay.moved(), rounds = L.reduce(function (m, x) { return Math.max(m, x.r); }, 0), day = DP.leagueDay('draft');
    var practice = '<section class="card"><h2>' + ui.icon('mock') + 'Practice</h2><p>The ' + y + ' draft against ' + (DP.E.teams.length - 1) + ' computer teams: ' + many(rounds, 'round') + ', in ' + (gone ? 'no real order (the site no longer has last season\'s finish; set one on <a href="#/draft?tab=day">Draft day</a>)' : 'the order it would have today') + ', with every player nobody has. It stays on this device.</p><div class="drr-form"><label>My team ' + ui.teamSelect('dr-me', door.me || me, door.me || me ? '' : 'Pick your team') + '</label><label>The others pick after ' + sel('dr-bot', [[1, '1 second'], [3, '3 seconds'], [8, '8 seconds'], [20, '20 seconds']], 3) + '</label><label>Time per pick ' + sel('dr-mytime', CLOCKS.slice(0, 5), 0) + '</label></div><p class="u-mb0"><button type="button" class="btn primary" id="dr-go">Start a practice draft</button></p></section>';
    // (first for whoever comes by the commissioner's link, or was signed in before: on a phone the way in stood below the fold, under "Start a practice draft")
    var league = '<section class="card"><h2>' + ui.icon('users') + 'The league\'s draft</h2><p>' + (day ? 'The draft is ' + esc(day) + '. ' : '') + 'The commissioner sends you a link and your team\'s password.</p><form id="dr-look" class="drr-form"><label>Address of the room <input type="text" id="dr-url" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off" placeholder="draft.example.com" value="' + esc(url) + '"></label><button class="btn">Find it</button></form><div id="dr-sign"></div></section>';
    // (the link the server's own window prints for the commissioner opens on the form, with the key in it; everybody else signs in or practices first)
    var keyed = !!door.key, set = '<details class="fine" id="dr-set"' + (keyed ? ' open' : '') + '><summary>For the commissioner: set the league\'s draft up</summary><div id="dr-setb"></div></details>';
    el.innerHTML = '<div class="page-head"><h1>' + ui.icon('target') + 'Draft room</h1><p class="sub">The prospect draft, live: whoever is on the clock picks, and every open room sees it at once.</p></div>' +
      (door.why ? '<div class="callout warn">' + ui.icon('alert') + ' ' + esc(door.why) + '</div>' : '') +
      (keyed ? set : '') + '<div class="grid g2">' + (url ? league + practice : practice + league) + '</div>' + (keyed ? '' : set);
    U.qs('#dr-go', el).onclick = function () { var t = U.qs('#dr-me', el).value; if (!t) { U.toast('Pick your team first'); U.qs('#dr-me', el).focus(); return; } door.why = ''; startPractice(t, { botSecs: +U.qs('#dr-bot', el).value, clock: +U.qs('#dr-mytime', el).value }); look.side = 'queue'; look.ph = 'players'; look.mid = ''; if (q.server) DP.go('draft-room'); else DP.render(); window.scrollTo(0, 0); };   // (with a server in the address that one's door came again, and the practice was gone)
    var box = U.qs('#dr-sign', el), h = null;
    function sign() {
      U.qs('#dr-look', el).hidden = !!(h && h.ok && h.setup);   // (found: who you are comes next. It stood above that, with a button, as if it were still to be done)
      if (!h) { box.innerHTML = ''; return; }
      box.innerHTML = !h.ok ? '<p class="bad" role="alert">' + esc(h.err) + '</p>' : !h.setup ? '<p>There is a draft server at this address, and no draft on it yet. The commissioner sets it up below.</p>' :
        '<form id="dr-in" class="drr-form"><p><b>' + esc(h.name) + '</b>' + (h.test ? ' <span class="badge info">try-out</span>' : '') + '<br><span class="small muted">at ' + esc(door.url.replace(/^https?:\/\//, '')) + '</span></p>' + (h.other ? '<p class="callout warn">This link is for another server than the one you signed in to last. Use it only if the commissioner sent it.</p>' : '') + '<label>I am <select id="dr-lt" autocomplete="username"><option value="">Pick your team</option>' + (Array.isArray(h.teams) ? h.teams : []).map(function (x) { return '<option value="' + esc(x.t) + '"' + (x.t === me ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '<option value="*commish*">The commissioner</option></select></label><label>Password <input type="password" id="dr-lp" autocomplete="current-password" autocapitalize="off" spellcheck="false">' + (h.same ? '<span class="small muted">The one your team has in the auction, unless it was changed in one of the two</span>' : '') + '</label><button class="btn primary">Sign in</button><p class="bad small" id="dr-le" role="alert"></p><p class="small muted">The commissioner has a team too? Sign in as the team. Then "I run this draft too" ' + (wideNow() ? 'under More' : 'in the menu beside the bell') + ' brings the commissioner\'s buttons.</p></form><p class="u-mb0"><button type="button" class="btn sm ghost" id="dr-else">Another address</button></p>';
    }
    function find(u, quiet) {
      u = cleanUrl(u); if (!u) { U.toast('Type the address the commissioner sent you'); return; } if (!quiet) box.innerHTML = '<p class="muted">Looking…</p>';
      api('GET', '/api/hello', undefined, u, null).then(function (j) {
        if (!el.isConnected || (quiet && !(j.ok && j.server === 'dynasty-puck-draft'))) return; door.url = u;
        h = j.ok && j.server === 'dynasty-puck-draft' ? j : { ok: false, err: j.ok && j.server === 'dynasty-puck-auction' ? 'That is the auction\'s address. The draft has one of its own' : j.ok ? 'That address answers, but it isn\'t a draft room' : j.err };
        if (h.ok) { h.other = q.server && U.store.get(UK, u) !== u; U.qs('#dr-url', el).value = u; } sign(); U.qs('#dr-samel', el).hidden = !(h.ok && h.from); if (U.qs('#dr-same', el).onchange) U.qs('#dr-same', el).onchange(); if (h.ok && !h.setup) U.qs('#dr-set', el).open = true;
        var no = !!(h.ok && h.setup && !boss(u)); U.qs('#dr-new', el).hidden = no; U.qs('#dr-first', el).hidden = !no;   // (one is set up already: only its commissioner can put another in its place)
      });
    }
    box.addEventListener('click', function (e) { if (!e.target.closest('#dr-else')) return; h = null; sign(); var i = U.qs('#dr-url', el); i.focus(); i.select(); });
    U.qs('#dr-look', el).addEventListener('submit', function (e) { e.preventDefault(); find(U.qs('#dr-url', el).value); });
    box.addEventListener('submit', function (e) {
      e.preventDefault(); var t = U.qs('#dr-lt', box).value, p = U.qs('#dr-lp', box).value, er = U.qs('#dr-le', box); if (!t || !p) { er.textContent = t ? 'Type your password' : 'Pick your team'; return; } er.textContent = '';
      api('POST', '/api/login', { team: t, password: p }, door.url, null).then(function (j) { if (!el.isConnected) return; if (!j.ok) { er.textContent = j.err + (j.http === 403 && t !== '*commish*' ? '. Lost it? The commissioner can make you a new one' : ''); return; } door.why = ''; U.store.set(UK, door.url);
        if (j.me.t && !DP.state.team) { DP.state.team = j.me.t; U.store.set('team', j.me.t); DP.teamBtn(); }   // (the rest of the site shows that team too, as after a sign-in to the auction)
        connect({ url: door.url, token: j.token, me: j.me }); DP.render(); });
    });
    setupBox(U.qs('#dr-setb', el), function () { return cleanUrl(U.qs('#dr-url', el).value); });
    if (url) find(url); else if (/^https?:$/.test(location.protocol) && !/\.github\.io$/.test(location.hostname)) find(location.origin, true);   // (the server can serve this site itself)
  }
  function boss(u) { var c = linked(); return c && c.url === u && c.me && c.me.c ? c.token : null; }   // signed in to that server as the commissioner
  function setupBox(box, urlNow) {
    var L = DP.draftDay.board(), d = A.defaults(), rounds = L.o.reduce(function (m, x) { return Math.max(m, x.r); }, 0);
    box.innerHTML = '<p id="dr-first" hidden>There is a draft on this server already. ' + (door.key ? 'To put a new one in its place, sign in as the commissioner first, below.' : 'Its commissioner can put a new one in its place, with the link that has a new setup key in it.') + '</p><div id="dr-new"><p>' + (door.key ? 'The address and the setup key came with your link.' : 'Start the server once (docs/DRAFT_AT_HOME.md), put its address above, then fill this in.') + ' The draft has ' + many(rounds, 'round') + ' and ' + many(L.o.length, 'pick') + '. It gets ' + (L.live && DP.draftDay.moved() ? '<b>the teams in no real order</b> (the site is on the new season and no longer has last season\'s finish: set the order on <a href="#/draft?tab=day">Draft day</a> first, or on the board before the first pick)' : L.live ? 'the order this site projects today' : 'the order that is on this device\'s Draft day tab') + ' and the players nobody has. The order can be changed until the first pick, a trade entered and the list of players brought up to date at any time.</p><form class="drr-form" id="dr-sf"><label>Setup key <input type="text" id="dr-key" value="' + esc(door.key) + '" autocomplete="off" autocapitalize="off" spellcheck="false"><span class="small muted">The server prints it when it starts</span></label><label id="dr-samel" hidden>Passwords <select id="dr-same"><option value="same">The ones the teams have in the auction</option><option value="">New ones, only for this draft</option></select><span class="small muted">Taken over once, now. Whoever changes a password later changes it in that room only: the draft and the auction don\'t follow each other</span></label><label>Your commissioner password <input type="text" id="dr-cpw" autocomplete="off" minlength="8" placeholder="Leave it empty and one is made"><span class="small muted">8 characters or more</span></label>' + rulesHtml(d) + '<label class="tog"><input type="checkbox" id="dr-test">A try-out: the computer picks for teams nobody is signed in to, and it can be started over</label><button class="btn primary">Set it up</button><p class="bad small" id="dr-se" role="alert"></p></form></div>';
    U.qs('#dr-same', box).onchange = function () { U.qs('#dr-cpw', box).placeholder = !U.qs('#dr-samel', box).hidden && this.value ? 'Leave it empty for the auction\'s' : 'Leave it empty and one is made'; };
    var sent = { k: '', mid: '' }, over = ''; rulesLive(box); U.qs('#dr-sf', box).addEventListener('submit', function (e) {
      e.preventDefault(); create(); });
    function create() {
      var er = U.qs('#dr-se', box), u = urlNow(), key = U.qs('#dr-key', box).value.trim(), pw = U.qs('#dr-cpw', box).value.trim(), test = U.qs('#dr-test', box).checked; er.textContent = !u ? 'The address of the server goes in the box above' : !key ? 'Type the setup key' : pw && pw.length < 8 ? 'The password needs 8 characters or more' : ''; if (er.textContent) return;
      var s = setupOf(Object.assign(rulesFrom(box), { test: test, bots: test }), (test ? 'try-' : 'draft-') + DP.draftDay.year());
      // (pressed again after an answer that was lost: under the same number, so the server gives that answer, passwords and all. Under a new one it said "already set up", and nobody had the passwords)
      var doc = { key: key, setup: s, commishPassword: pw || undefined, confirm: over || undefined, signIn: !U.qs('#dr-samel', box).hidden && U.qs('#dr-same', box).value || undefined }, k = u + JSON.stringify(doc); if (sent.k !== k) sent = { k: k, mid: rid() }; doc.mid = sent.mid;
      api('POST', '/api/setup', doc, u, boss(u)).then(function (j) {
        if (!box.isConnected) return; over = '';
        if (j.http === 409 && /START OVER/.test(j.err)) return void ui.ask('Put a new draft in the place of the one on this server? That one is kept in the backups. Everybody is signed out, and passwords made for it stop working.', 'Replace it', { input: '', label: 'Type START OVER', careful: true }).then(function (y) { if (y === null || !box.isConnected) return; if (y.trim().toUpperCase() !== 'START OVER') { er.textContent = 'Nothing was changed: type START OVER to replace it'; return; } over = 'START OVER'; create(); });
        if (!j.ok) { er.textContent = j.err; return; } door.key = ''; U.store.set(UK, u); var up = U.qs('#dr-sign'); if (up) up.innerHTML = '<p>The draft is set up at this address.</p>';   // ("no draft on it yet" stood there on)
        var link = location.href.replace(/#.*$/, '') + U.hash('draft-room', null, { server: u }), kept = j.kept || [], fresh = s.teams.filter(function (x) { return j.passwords[x.t]; }), cpw = pw || j.commishPassword;
        var txt = s.settings.name + '\n' + link + '\n\n' + (kept.length ? (fresh.length ? many(kept.length, 'team') + ' sign' + (kept.length === 1 ? 's' : '') : 'Every team signs') + ' in with the password it has in the auction.\n' : '') + (cpw ? 'Commissioner: ' + cpw + '\n' : kept.length ? 'Commissioner: the auction\'s password too.\n' : '') + fresh.map(function (x) { return x.name + ': ' + j.passwords[x.t]; }).join('\n');
        box.innerHTML = '<div class="callout">' + ui.icon('key') + ' <b>It is set up. ' + (fresh.length || cpw ? 'Keep these passwords now: they are shown this once.</b> Send each team its own, with the link.' : 'Send everybody the link:</b> they sign in as in the auction.') + '</div><pre class="drr-pw">' + esc(txt) + '</pre><div class="controls"><button type="button" class="btn primary" id="dr-cp">' + (fresh.length ? 'Copy the whole list' : 'Copy') + '</button><button type="button" class="btn" id="dr-dl">Save as a file</button></div>' +
          (fresh.length ? '<p>What to send to each team, the link and its own password. Press one to copy it:</p><div class="controls" id="dr-each">' + fresh.map(function (x) { return '<button type="button" class="btn sm" data-c="' + esc(x.t) + '">' + esc(x.name) + '</button>'; }).join('') + '</div>' : '') + '<div class="controls"><button type="button" class="btn' + (fresh.length || cpw ? '' : ' primary') + '" id="dr-in2">To the room</button></div><p class="small muted">You go in as the commissioner. You have a team too? Sign in as your team instead, then press "I run this draft too" in the room\'s menu: both in one.</p>';
        var safe = !fresh.length && (!cpw || cpw === pw), top = U.qs('.callout', box);
        U.qs('#dr-cp', box).onclick = function () { safe = true; U.copy(txt, 'Copied'); }; U.qs('#dr-dl', box).onclick = function () { safe = true; U.download('draft-passwords.txt', txt, 'text/plain'); };
        U.qs('#dr-in2', box).onclick = function () { (safe ? Promise.resolve(true) : ui.ask('Go on without the passwords? You haven\'t copied or saved the list, and it isn\'t shown again.', 'Go without them', { careful: true })).then(function (y) { if (!y) return; connect({ url: u, token: j.token, me: j.me }); DP.render(); }); };
        if (fresh.length) U.qs('#dr-each', box).onclick = function (e) { var c = e.target.closest('[data-c]'), x = c && fresh.filter(function (y) { return y.t === c.dataset.c; })[0]; if (!x) return; U.copy(invite(u, s.settings.name, x.name, j.passwords[x.t]), 'Copied, to send to ' + x.name); if (!/^✓/.test(c.textContent)) c.textContent = '✓ ' + c.textContent; };
        top.tabIndex = -1; top.focus({ preventScroll: true }); top.scrollIntoView({ block: 'center' });   // (a phone stayed at the end of the form, and "keep these passwords now" was above it)
      });
    }
  }

  // the league's draft as this device can see it, for the Draft day tab: from the room when it's open, else asked for once. null: not signed in to one
  function linked() { var c = U.store.get(CK, null); return c && c.url && c.token ? c : null; }
  function picks() {
    var c = linked(); if (!c) return Promise.resolve(null); if (R && R.mode === 'server' && fine(R) && R.v && R.pool) return Promise.resolve({ ok: true, v: R.v });
    return Promise.all(['/api/state', '/api/pool'].map(function (p) { return api('GET', p, undefined, c.url, c.token); })).then(function (a) { var v = a[0].view; if (!v || v.room !== A.ROOM || !a[1].pool) return { ok: false, err: a[0].err || a[1].err || 'The draft room didn\'t answer' }; v.pool = a[1].pool; return { ok: true, v: v }; });
  }
  DP.draftRoom = { now: function () { return R; }, draw: function () { if (shown()) page.draw(); }, name: tn, linked: linked, picks: picks, players: players, setup: setupOf, hurry: hurry, who: who };   // (for the tests)
  DP.pages['draft-room'] = { title: 'Draft room', render: function (el, hsh) {
    var q = hsh.q || {}, c = U.store.get(CK, null), srv = cleanUrl(q.server); if (!(c && c.url && c.token && c.me)) c = null;
    // the setup key goes into the form and out of the address, which gets copied, shared and kept in the history (as in the auction)
    if (q.key) { door.key = String(q.key); history.replaceState(history.state, '', location.href.replace(/([?&])key=[^&]*&?/, '$1').replace(/[?&]$/, '')); } else if (!srv) door.key = '';
    if (door.key && srv) { close(); return doorPage(el, q); }
    // (the link to watch opens the board for a TV. On a phone that is 14 teams on 390 pixels with half the names cut off: there it is the room, at its board)
    var tv = q.v === 'tv' && !(q.watch && !wideNow());
    if (q.watch && srv && !(c && c.url === srv)) {   // a view-only link: straight in
      el.innerHTML = '<p class="muted">Opening the draft…</p>'; var go = function () { api('POST', '/api/watch', { key: q.watch }, srv, null).then(function (j) { if (!el.isConnected) return; if (!j.ok) { door.why = j.err; DP.go('draft-room'); return; } connect({ url: srv, token: j.token, me: j.me }); if (!tv) look.ph = 'board'; DP.go('draft-room', null, { v: tv ? 'tv' : undefined }); }); };
      if (c) ui.ask('Watch another draft?\nIt signs this device out of ' + c.url + '.', 'Watch it', { careful: true }).then(function (y) { if (y) go(); else DP.go('draft-room'); }); else go(); return;
    }
    if (c && (!srv || srv === c.url)) { if (!(R && R.mode === 'server' && R.conn.token === c.token)) { connect(c); if (q.watch && !tv) look.ph = 'board'; } return room(el, tv === (q.v === 'tv') ? q : Object.assign({}, q, { v: '' })); }
    if (!srv) { var x = R && R.mode === 'practice' && q.v !== 'tv' ? { t: R.me.t, S: R.S, at: R.seen } : readPractice(); if (x) { openPractice(x); return room(el, q); } }
    close(); var gone = lost(); if (gone) door.why = gone; doorPage(el, q);
  } };
})();
