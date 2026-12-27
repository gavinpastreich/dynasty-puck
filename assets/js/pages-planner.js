/* Dynasty Puck HQ - Offseason Planner: a team's summer in the order it happens. The calls (who to keep, for how long), the
 * cap space they leave, the auction targets that fit, then the auction room.
 *   Roster planner: the calls due next summer with the cap space each choice leaves, then the roster season by season with
 *     those calls, the later ones and the auction targets in it.
 *   League outlook: every team's commitments by season and what comes off the books each summer.
 *   Decisions: every re-sign call and ELC next summer (pages-cap.js).
 *   Auction plan: budgets, player pool, targets (pages-warroom.js).
 *   Signing Sim: try signings and drops now (pages-sims.js).
 * The calls are saved per team on this device only (localStorage dp_plan_<team>, read through DP.planOf); the targets are
 * the auction room's private plan (DP.myPlan in pages-auctiongame.js). */
(function () {
  'use strict';
  var DP = window.DP, U = DP.U, ui = DP.ui, esc = U.esc, C = DP.C;
  DP.pages = DP.pages || {};
  var EVENT = { ufa: 'UFA (to the auction)', rfa: 'RFA decision', elcup: 'ELC up', sign: 'ELC to sign' };
  var yr = function (y) { return DP.E.Y0 + y; };
  var known = function (v) { return v !== null && v !== undefined; };

  // ---------------------------------------------------------------- one player under a plan
  // plan entry (one of): { elc: 0|1|2 } MNR's first deal · { dec: { y: years|0 } } re-sign call · { rebuy: 1 } win back at
  // auction, at the projected price. tg: he's an auction target { pay ($M), term }, at that price instead
  function pathOf(p, pl, tg) {
    var E = DP.E, cp = pl && (pl.elc !== undefined || pl.dec) ? E.costPath(p, p.yWar, pl) : { cost: p.yCost, status: p.yStatus };
    var cost = cp.cost.slice(), status = cp.status.slice();
    var a = !tg && pl && pl.rebuy && E.auctionPrice(p, 1); if (a) { tg = { pay: Math.round((E.htdTeam(p) ? E.htdPrice(a.mid) : a.mid) * 100) / 100, term: a.term }; } // (hometown discount if he qualifies)
    if (tg && status[1] === 'UFA') for (var k = 0; k < tg.term && 1 + k < 7; k++) { cost[1 + k] = tg.pay; status[1 + k] = 'Auction'; }
    return { cost: cost, status: status };
  }
  // the next call a GM makes on a player: { kind, y (season it takes effect; 1 = 2027-28), opts: [[value, label]], cur, model,
  // made: picked on this device, or already in the auction room }
  function choiceOf(p, pl) {
    var E = DP.E, R = E.RULES;
    if (p.ct === 'MNR') {
      if (!known(p.grad) || p.grad + 1 > 6) return null;
      var def = String(R.elcYears || 2);
      return { kind: 'elc', y: p.grad + 1, model: def, cur: pl && pl.elc !== undefined ? String(pl.elc) : def, made: !!pl && pl.elc !== undefined,
        opts: [['2', 'Sign ELC: 2 yrs @ ' + U.m(R.elcSalary)], ['1', 'Sign ELC: 1 yr @ ' + U.m(R.elcSalary)], ['0', 'Release']] };
    }
    var d = E.nextDecision(p);
    if (d && d.opts) {
      var model = d.model || d.pick, mv = model ? String(model.L) : '0';
      var mine = pl && pl.dec ? pl.dec[d.y] : undefined;
      return { kind: 'dec', y: d.y, model: mv, cur: mine !== undefined ? String(mine) : mv, made: mine !== undefined, up: d.kind,
        opts: d.opts.map(function (o) { return [String(o.L), (d.kind === 'elcUp' && o.L === 1 ? '1-yr ELC ext' : 'Re-sign ' + o.L + ' yr' + (o.L > 1 ? 's' : '')) + ' @ ' + U.m(o.price)]; })
          .concat([['0', 'Let him go']]) };
    }
    if (p.yStatus && p.yStatus[1] === 'UFA' && p.yStatus[0] !== 'UFA') { // contract up (or 27+): back to the auction next summer
      var a = E.auctionPrice(p, 1), price = a && (E.htdTeam(p) ? E.htdPrice(a.mid) : a.mid);   // (no price level yet: E.auction.none)
      return { kind: 'rebuy', y: 1, model: '', cur: a && pl && pl.rebuy ? '1' : '',
        opts: !a ? [['', 'Leaves: UFA auction']] : [['', 'Leaves: UFA auction'], ['1', 'Win him back ~' + U.m(price) + ' × ' + a.term + ' yr' + (a.term > 1 ? 's' : '') + (E.htdTeam(p) ? ' (hometown' + U.htdIf(1) + (E.htdUnsure(p) ? ', unconfirmed' : '') + ')' : '')]] };
    }
    return null;
  }
  // the next contract event for a rostered player (facts and the rules, no plan): { y: summer (1 = 2027), type, sal }
  DP.contractEvent = function (p) {
    var E = DP.E;
    if (!p.gm) return null;
    if (p.ct === 'MNR') return known(p.grad) && p.grad + 1 <= 6 ? { y: p.grad + 1, type: 'sign', sal: 0 } : null;
    var last = function (y) { return typeof p.cy[y - 1] === 'number' ? p.cy[y - 1] : p.sal26; }, d = E.nextDecision(p);
    if (d) return { y: d.y, type: d.why === 'age' ? 'ufa' : d.kind === 'elcUp' ? 'elcup' : 'rfa', sal: last(d.y), d: d };
    var i = p.yStatus ? p.yStatus.indexOf('UFA') : -1;
    return i > 0 ? { y: i, type: 'ufa', sal: last(i) } : null;
  };
  // "2-yr ELC, signed 2026" for a contract the sheet has a term for
  DP.dealText = function (p) {
    if (!p.c || !p.c.term || p.ct === 'MNR') return '';
    return p.c.term + '-yr ' + (p.ct === 'ELC1' ? 'ELC' : p.ct === 'RFA1' ? 'RFA deal' : p.ct === 'BID' ? 'auction deal' : 'deal') + (p.c.signed ? ', signed ' + p.c.signed : '');
  };

  // ---------------------------------------------------------------- a team's own calls, kept on this device
  // dp_plan_<team>: { _s: the season they are for ("2027-28"), <player>: { elc } or { dec } }. The one place they are kept: the
  // Auction plan tab, My plan and the auction room's Contract calls read them here too. Only calls that can still be made are
  // returned, and a call already made in the auction room stands in for the one planned (r: 1)
  DP.planOf = function (t) {
    var E = DP.E, k = 'plan_' + t, raw = U.store.get(k, null), out = {}, back = [], room = (DP.roomCalls && DP.roomCalls(t)) || {};
    raw = raw && typeof raw === 'object' ? raw : {};
    if (!raw._s && Object.keys(raw).length) { raw._s = E.YEARS[1]; U.store.set(k, raw); }   // (kept before they had a season)
    if (raw._s !== E.YEARS[1]) raw = {};
    (E.rosters[t] || []).forEach(function (p) {
      var e = raw[p.id], ch = e || p.id in room ? choiceOf(p, null) : null; if (!ch) return;
      if (ch.y === 1 && p.id in room && ch.kind !== 'rebuy') { out[p.id] = ch.kind === 'elc' ? { elc: room[p.id], r: 1 } : { dec: { 1: room[p.id] }, r: 1 }; return; }
      if (!e) return;
      if (e.rebuy && DP.myPlan) { back.push(p); return; }   // "win him back" was a mark in here until he could go on My plan
      var v = ch.kind === 'elc' ? e.elc : ch.kind === 'dec' ? e.dec && e.dec[ch.y] : e.rebuy;
      if (v !== undefined && v !== null && ch.opts.some(function (o) { return o[0] === String(v); })) out[p.id] = e;
    });
    if (back.length) { back.forEach(function (p) { delete raw[p.id]; }); U.store.set(k, raw); DP.myPlan.add(t, back); }
    return out;
  };
  function keep(t, fn) {
    var pl = DP.planOf(t), o = { _s: DP.E.YEARS[1] }; fn(pl);
    Object.keys(pl).forEach(function (id) { if (!pl[id].r) o[id] = pl[id]; });
    if (Object.keys(o).length > 1) U.store.set('plan_' + t, o); else U.store.del('plan_' + t);
  }
  // cost and status by season of the players these calls are about, for the auction pages (AU.hqSetup's paths)
  DP.planPaths = function (t) { var pl = DP.planOf(t), o = {}; Object.keys(pl).forEach(function (id) { if (!pl[id].rebuy) o[id] = pathOf(DP.E.byId[id], pl[id]); }); return o; };

  // ---------------------------------------------------------------- one team under a plan
  // rows: every player with his cost and status by season; yrs: committed money, cap, space and roster counts by season.
  // targets ([{ id, pay ($M), term }]): auction targets counted as won, his own players and others' (those rows have tg)
  DP.planFor = function (t, plan, targets) {
    var E = DP.E, ROSTER = E.rosterLimit(), tgs = {};
    plan = plan || {}; (targets || []).forEach(function (x) { tgs[x.id] = x; });
    var rows = E.rosters[t].map(function (p) {
      var pl = plan[p.id] || null, tg = tgs[p.id], path = pathOf(p, pl, tg); delete tgs[p.id];
      return { p: p, pl: pl, cost: path.cost, status: path.status, ch: choiceOf(p, pl) };
    });
    (targets || []).forEach(function (x) {
      var p = E.byId[x.id]; if (!tgs[x.id] || !p) return;
      var no = E.YEARS.map(function () { return null; }), un = no.map(function () { return 'UFA'; }), k; no = no.slice();
      for (k = 0; k < x.term && 1 + k < no.length; k++) { no[1 + k] = x.pay; un[1 + k] = 'Auction'; }
      rows.push({ p: p, pl: null, cost: no, status: un, ch: null, tg: x });
    });
    var pen = E.penaltiesOf(t);
    var yrs = E.YEARS.map(function (_, y) {
      var o = { y: y, cap: E.capOf(t, y), dead: E.sum(pen.map(function (d) { return d.amt[y] || 0; })), signed: 0, elc: 0, re: 0, auc: 0, n: 0, nSigned: 0, nElc: 0, pos: { F: 0, D: 0, G: 0 }, mnr: 0, off: 0 };
      rows.forEach(function (r) {
        var c = r.cost[y], s = r.status[y], p = r.p;
        if (r.tg && y === 0) return;
        if (y === 0) { // this season: the 23 are whoever sits in Active and Bench slots; IR and Minors slots are off the cap
          if (p.ct === 'MNR') o.mnr++;
          if (p.fs === 'A' || p.fs === 'R') { o.n++; o.pos[p.slot] = (o.pos[p.slot] || 0) + 1; }
          if (typeof c === 'number') { if (E.offCap(p)) o.off += c; else { o.signed += c; if (p.ct !== 'MNR') o.nSigned++; } }
          return;
        }
        if (s === 'MNR') { o.mnr++; return; }
        if (typeof c !== 'number') return;
        o.n++; o.pos[p.slot] = (o.pos[p.slot] || 0) + 1;
        if (s === 'ELC') { o.elc += c; if (r.status[y - 1] === 'MNR') o.nElc++; }
        else if (s === 'Auction') o.auc += c;
        else if (/^(RFA|ELC ext)/.test(s)) o.re += c;
        else { o.signed += c; o.nSigned++; }
      });
      o.total = o.signed + o.elc + o.re + o.auc + o.dead; o.space = o.cap - o.total; o.open = ROSTER - o.n;
      return o;
    });
    return { rows: rows, yrs: yrs };
  };
  // what a team takes into next summer's auction with its calls (plan: DP.planOf unless given), in $0.01M and added up as the
  // auction room adds up its cap sheet: { space, open, per: money per open spot, most: on one player, keeping the minimum for
  // each other spot, n, pos }. Every page that shows a team's own auction money reads it here, or from the room's rules on
  // the same calls: tools/test/summer_check.js holds the two together for all 14 teams
  var cents = function (x) { return Math.round(+((x || 0) * 100).toFixed(4)); };   // each salary in whole cents of $1M, half a one up: every sum of them the same way
  DP.auctionMoney = function (t, plan) {
    var E = DP.E, P = DP.planFor(t, plan || DP.planOf(t)), o = P.yrs[1], c100 = cents;
    var cap = c100(E.capY(1)) + c100(E.capOf(t, 1) - E.capY(1)), space = P.rows.reduce(function (a, r) { return a - (typeof r.cost[1] === 'number' ? c100(r.cost[1]) : 0); }, cap - c100(o.dead));
    return { cap: cap, space: space, open: o.open, per: o.open > 0 ? Math.max(0, Math.round(space / o.open)) : 0, most: o.open > 0 ? Math.max(0, space - (o.open - 1) * c100(E.RULES.minSalary)) : 0, n: o.n, pos: o.pos };
  };
  // the four figures, the same on the planner and its auction plan (and, in the room's own drawing, on My plan)
  var fm = DP.fmM = function (c) { return c < 0 ? '-' + fm(-c) : window.DPA ? DPA.fmtM(c) : U.m(c / 100); };
  // what next season's cap space counts, for wherever that number stands: the contract calls due next summer and whose they are
  // (until one is made on this device the site's pick counts). { list: the calls, best player first, left: still to decide, kept: "2 ELCs
  // signed ($3.00M), 2 let go", signed: the space ($0.01M) under only the contracts signed today }
  DP.callsIn = function (t) {
    var E = DP.E, plan = DP.planOf(t), L = callsOf(DP.planFor(t, plan)).sort(function (a, b) { return b.p.DV - a.p.DV; }), c100 = function (r) { return typeof r.cost[1] === 'number' ? cents(r.cost[1]) : 0; };
    var on = L.filter(c100), elc = on.filter(function (r) { return r.ch.kind === 'elc'; }), re = on.filter(function (r) { return r.ch.kind !== 'elc'; }), sum = function (a) { return ' (' + fm(E.sum(a.map(c100))) + ')'; };
    return { list: L, left: L.filter(function (r) { return !r.ch.made; }).length, signed: DP.auctionMoney(t, plan).space + E.sum(L.map(c100)),
      kept: [elc.length ? count(elc.length, 'ELC') + ' signed' + sum(elc) : '', re.length ? re.length + ' re-signed' + sum(re) : '', L.length > on.length ? (L.length - on.length) + ' let go' : ''].filter(Boolean).join(', ') };
  };
  DP.callsNote = function (t) {
    var X = DP.callsIn(t), n = X.list.length, me = DP.state.team, who = me && t !== me ? 'their' : 'your', did = n - X.left; if (!n) return '';
    return 'The cap space counts ' + (!did ? 'the site\'s pick (★) on ' + who + ' ' + calls(n) + ' until ' + (who === 'your' ? 'you decide' : 'they are made') : !X.left ? who + ' ' + calls(n) : who + ' ' + count(did, 'contract call') + ' and the site\'s (★) on the ' + X.left + ' still to decide') +
      ': ' + X.kept + '. With only the contracts signed today it is <b>' + fm(X.signed) + '</b>.';
  };
  DP.auctionTiles = function (t, M) {
    var E = DP.E, base = DP.auctionMoney(t, {}), room = E.rosterLimit(), note = DP.callsNote(t);
    return '<div class="stats pl-money">' +
      DP.statTile('Cap space ' + E.YEARS[1], '<span class="' + (M.space < 0 ? 'bad' : '') + '">' + fm(M.space) + '</span>', fm(M.cap - M.space) + ' of ' + fm(M.cap) + (base.space !== M.space ? ' · ' + fm(base.space) + ' on the site\'s picks' : '')) +
      DP.statTile('Open spots', M.open < 0 ? '<span class="bad">' + (-M.open) + ' too many</span>' : String(M.open), M.n + ' of ' + room + ' filled · F ' + M.pos.F + ' · D ' + M.pos.D + ' · G ' + M.pos.G) +
      DP.statTile('Per open spot', M.open > 0 ? fm(M.per) : '–', M.open > 0 ? 'if you fill every one' : 'no spot to fill') +
      DP.statTile('Most on one player', fm(M.most), M.open > 0 ? 'keeps $' + E.RULES.minSalary + 'M for each other spot' : 'no spot to fill') + '</div>' +
      (note ? '<p class="small muted pl-short pl-counts">' + note + '</p>' : '');
  };

  // once the season is over, the cap tile of the Dashboard and the Team Hub: next season's room, as the planner has it
  DP.capNextTile = function (t) {
    var E = DP.E; if (!E.seasonOver()) return '';
    var M = DP.auctionMoney(t), mine = Object.keys(DP.planOf(t)).length;
    return DP.statTile('Cap space ' + E.YEARS[1], '<span class="' + (M.space < 0 ? 'bad' : '') + '">' + fm(M.space) + '</span>',
      { h: (M.open < 0 ? '<span class="bad">' + (-M.open) + ' player' + (M.open === -1 ? '' : 's') + ' too many</span>' : M.open + ' open spot' + (M.open === 1 ? '' : 's')) + ' · ' + (mine ? 'with your calls so far' : 'on the site\'s contract picks') }, '', U.hash('offseason', null, { team: t === DP.state.team ? undefined : t }));
  };

  // ---------------------------------------------------------------- page
  DP.pages.offseason = {
    title: 'Offseason Planner',
    render: function (el, hsh) {
      var E = DP.E, q = hsh.q, me = DP.state.team, tab = /^(league|dec|auction|try)$/.test(q.tab) ? q.tab : 'plan';
      // no team in the address: your own, and on Decisions the whole league's (your own calls are on the roster planner)
      var own = tab === 'dec' ? '' : me || '', asked = q.team !== undefined && (E.rosters[q.team] || q.team === '') ? q.team : undefined, t = asked === undefined ? own : asked;
      var go = function (o) { DP.go('offseason', null, Object.assign({ tab: tab === 'plan' ? '' : tab, team: asked || undefined, s: q.s, mode: q.mode }, o || {})); };
      var h = '<div class="page-head"><h1>' + ui.icon('offseason') + 'Offseason Planner</h1><p class="sub">The summer in order: who to keep, the cap space that leaves, who to go after with it, then the auction.</p></div>';
      h += ui.moreRow('<div class="seg tviews" role="group" aria-label="Planner views">' + [['plan', 'Roster planner'], ['dec', 'Decisions'], ['auction', 'Auction plan'], ['try', 'Signing Sim'], ['league', 'League']].map(function (x) { return '<button data-tab="' + x[0] + '" class="' + (tab === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>') +
        (tab !== 'league' ? '<div class="controls"><label>Team ' + ui.teamSelect('os-team', t, tab === 'dec' ? 'All teams' : 'Choose a team…') + '</label></div>' : '') + '<div id="os-step"></div><div id="os-body"></div>';
      el.innerHTML = h;
      ui.showOn(el);
      U.qsa('[data-tab]', el).forEach(function (b) { b.addEventListener('click', function () { go({ tab: b.dataset.tab === 'plan' ? '' : b.dataset.tab }); }); });
      var ts = U.qs('#os-team', el); if (ts) ts.addEventListener('change', function (e) { go({ team: e.target.value === own ? undefined : e.target.value }); });
      var body = U.qs('#os-body', el);
      if (tab === 'league') leagueTab(body, q, go);
      else if (tab === 'dec') DP.decisionTables(body, t);
      else if (tab === 'auction') { DP.auctionPlan(body, t); U.qs('#os-step', el).onclick = function (e) { if (e.target.closest('[data-step]')) U.qs('#au-plan', el).scrollIntoView({ block: 'center' }); }; }
      else if (!t) body.innerHTML = ui.teamAsk('its summer: who to keep, the cap space left and who to go after', true);
      else if (tab === 'try') DP.signingView(body, t);
      else planTab(body, t);
      if (!t || (me && t !== me) || (tab !== 'plan' && tab !== 'auction')) return;
      // the next step, drawn again when a target goes on or off, and when the auction room answers (a manager signed in to it)
      var seen = null, step = function () {
        var box = U.qs('#os-step', el); if (!box || !document.body.contains(box)) return false;
        var h = stepHtml(stepOf(t, tab)), k = JSON.stringify((DP.roomCalls && DP.roomCalls(t)) || {}), was = seen; seen = k;
        if (was !== null && was !== k) { DP.render(); return false; }   // (a call made in the room moves everything below too)
        if (box._h !== h) box.innerHTML = box._h = h;
      };
      step();
      if (DP.myPlan && tab === 'auction') DP.myPlan.watch(step);   // (the roster planner draws itself again: planTab)
      if (DP.AU && DP.AU.conn && DP.AU.conn.mode === 'server' && DP.AU.conn.token) { DP.AU.on(step); DP.AU.h.ensureStarted(); }
    }
  };

  // ---------------------------------------------------------------- the next step
  function count(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function calls(n) { return n === 1 ? 'contract call' : count(n, 'contract call'); }   // "your contract call", "your 4 contract calls"
  // the calls due next summer (a player whose rights just end is no call: he can only be won back)
  function callsOf(P) { return P.rows.filter(function (r) { return r.ch && r.ch.y === 1 && r.ch.kind !== 'rebuy'; }); }
  function here(t, tab) { return U.hash('offseason', null, { tab: tab, team: t === DP.state.team ? '' : t }); }
  // [what to do now, the button, where it goes (null: further down this page)], from what is decided on this device and,
  // once the auction is set up and this device is signed in to it (DP.roomNow), from the room
  function stepOf(t, tab) {
    var E = DP.E, plan = DP.planOf(t), L = callsOf(DP.planFor(t, plan)), left = L.filter(function (r) { return !r.ch.made; }).length, M = DP.auctionMoney(t, plan);
    var MP = DP.myPlan, pl = MP ? MP.of(t) : null, n = pl ? pl.on.length : 0, my = MP ? MP.href(t) : '', rm = DP.roomNow ? DP.roomNow(t) : null, over = E.seasonOver();
    if (rm && rm.status === 'live') return ['The auction is on.', 'Go to the room', '#/auction-room'];
    if (rm && rm.status === 'done') return ['The auction is over.', 'How your plan went', my];
    if (rm && rm.open && rm.left) return ['Make your ' + calls(rm.left) + ' in the auction room' + (rm.by ? ' by ' + esc(rm.by) : '') + '.' + (Object.keys(plan).some(function (id) { return !plan[id].r; }) ? ' It suggests what you picked here.' : ''), 'Contract calls', '#/auction-calls'];
    if (left && !(rm && !rm.open)) return [(left < L.length ? left + ' of your ' + count(L.length, 'contract call') + ' still to decide.' : 'Decide on your ' + calls(L.length) + '.') + ' Each choice shows the cap space it leaves.' +
      (over ? DP.auctionQuiet() ? ' You make them for real when the commissioner asks for them, before the auction.' : ' You make them for real in the auction room, before it opens.' : E.tradesClosed() || !E.deadlineText() ? '' : ' It\'s a draft: trades are open until ' + E.deadlineText().replace(/,.*/, '') + '.'), left < L.length ? 'Go on' : 'Start', tab === 'plan' ? null : here(t)];
    if (!n) return ['Pick who to go after with ' + fm(Math.max(0, M.space)) + ' for ' + count(Math.max(0, M.open), 'open spot') + '.', 'See who fits', tab === 'auction' ? null : here(t, 'auction')];
    var sum = count(n, 'target') + ', ' + fm(pl.cost) + ' of your ' + fm(Math.max(0, pl.money)) + ' at your price' + (n === 1 ? '' : 's');
    if (pl.left < 0 || pl.more < 0) return ['Your plan doesn\'t fit: ' + sum + (pl.more < 0 ? ', and ' + (-pl.more) + ' more than your open spots' : '') + '.', 'Fix it on My plan', my];
    var hq = pl.on.filter(function (x) { return !x.typed; }).length;
    if (hq) return ['Set your own prices: ' + (hq === n ? 'your ' + count(n, 'target') + (n === 1 ? ' has none' : ' have none') : hq + ' of your ' + n + ' targets have none') + ' yet.', 'My plan', my];
    return ['Your plan is set: ' + sum + '. ' + (rm ? 'The auction opens ' + (esc(rm.at) || 'when the commissioner starts it') + '.' : DP.auctionQuiet() ? 'It waits here for the ' + (over ? 'auction.' : 'summer.') : over ? 'Sign in to the auction room when the commissioner sends your password.' : 'The auction room shows it next summer.'), rm || !over || DP.auctionQuiet() ? 'My plan' : 'Sign in', rm || !over || DP.auctionQuiet() ? my : '#/auction-setup'];
  }
  // the same step for "What needs me today" once the season is over (needs.js): { html, href, hot: the auction room waits for you }
  DP.summerStep = function (t) {
    var x = stepOf(t), who = callsOf(DP.planFor(t, DP.planOf(t))).filter(function (r) { return !r.ch.made; }).sort(function (a, b) { return b.p.DV - a.p.DV; }).map(function (r) { return r.p; });
    return { html: x[0], href: x[2], hot: /auction-(room|calls)$/.test(x[2]), who: /contract call/.test(x[0]) && x[2] !== '#/auction-calls' ? who : [] };
  };
  // "Next: decide on your 8 contract calls."; where there is nothing to do ("The auction is on.") it says just that
  function stepHtml(x) { return '<div class="callout pl-step"><span>' + (/^(The|Your) .*? (is|doesn't)/.test(x[0]) ? x[0].replace(/^[^.:]*/, '<b>$&</b>') : '<b>Next:</b> ' + x[0].charAt(0).toLowerCase() + x[0].slice(1)) + '</span>' + (x[2] ? '<a class="btn sm primary" href="' + x[2] + '">' + x[1] + '</a>' : '<button type="button" class="btn sm primary" data-step="1">' + x[1] + '</button>') + '</div>'; }

  // ---------------------------------------------------------------- Roster planner tab
  function cell(r, y) {
    var E = DP.E, c = r.cost[y], s = r.status[y], prev = y > 0 ? r.status[y - 1] : null, td = function (cls, txt, tip) { return '<td class="num yc ' + cls + '"' + (tip ? ' title="' + esc(tip) + '"' : '') + '>' + txt + '</td>'; };
    if (s === 'MNR') return td('c-mnr', 'MNR', 'MNR contract: $0, in the minors until he graduates');
    if (typeof c !== 'number') {
      if (y > 0 && prev && prev !== 'UFA') return td('c-ufa', prev === 'MNR' ? 'released' : 'UFA', prev === 'MNR' ? 'Released instead of signing his ELC' : 'Rights end: back to the auction in summer ' + yr(y));
      return td('c-none', '');
    }
    var signed = y === 0 || s === 'contract' || s === r.p.ct; // a deal that exists today (an RFA1 contract is not a re-sign to come)
    if (!signed && s === 'ELC') return td('c-elc', U.m(c) + '<span>ELC</span>', prev === 'MNR' ? 'Entry-level deal signed in summer ' + yr(y) : 'Entry-level deal');
    if (!signed && s === 'Auction') return td('c-auc', '~' + U.m(c) + '<span>auction</span>', 'Planned for the summer ' + yr(1) + ' auction (a plan, not a contract)');
    if (!signed && s === 'ELC ext') return td('c-re', U.m(c) + '<span>ELC ext</span>', '1-year ELC extension, then UFA');
    if (!signed && /^RFA/.test(s)) return td('c-re', U.m(c) + '<span>re-sign</span>', 'Re-signed as an RFA (' + s.replace('RFA ', '') + ' deal): planned, not signed yet');
    var off = y === 0 ? E.offCap(r.p) : null;
    return td('c-con' + (off ? ' c-off' : ''), U.sal(c) + (off ? '<span>' + (off === 'IR' ? 'IR' : 'minors') + '</span>' : ''), off ? 'Off the ' + DP.sy(0) + ' cap while in ' + (off === 'IR' ? 'an IR' : 'a Minors') + ' slot' : 'Under contract');
  }
  // the calls due next summer, one box each as on the auction room's Contract calls page, with the cap space every choice leaves
  var UP = { rfaInit: 'RFA deal up', rfa: 'RFA deal up', elcUp: 'Entry-level deal up' };
  function callsCard(t, B, M) {
    var E = DP.E, L = callsOf(B).sort(function (a, b) { return b.p.DV - a.p.DV; }), left = L.filter(function (r) { return !r.ch.made; }).length, mine = t === DP.state.team || !DP.state.team;
    var gone = B.rows.filter(function (r) { return r.ch && r.ch.kind === 'rebuy' && r.status[0] !== 'UFA'; }).sort(function (a, b) { return (b.cost[0] || 0) - (a.cost[0] || 0) || b.p.DV - a.p.DV; });
    var h = '<div class="card" id="pl-calls"><h2>' + (mine ? 'Your' : 'Contract') + ' calls, summer ' + yr(1) + (L.length ? ' <span class="badge ' + (left ? 'warn' : 'good') + '">' + (left ? (L.length - left) + ' of ' + L.length + ' decided' : 'all decided') + '</span>' : '') + '</h2>';
    if (!L.length) h += '<p class="muted">No player here has a deal up or is due to graduate, so there is nothing to decide.</p>';
    else h += '<div class="hint">Every player whose entry-level or RFA deal ends and every graduated prospect, with the ' + E.YEARS[1] + ' cap space each choice leaves. ★ is the site\'s pick (the best projected surplus), and it counts until you pick. It keeps him where that beats losing him; “cheaper to win back at the auction” = the price there is under what ★ costs, if nobody outbids ' + (mine ? 'you' : 'this team') + '. Your picks stay on this device' + (DP.auctionQuiet() ? '' : '; the auction room suggests them when the real calls are made') + '. “For ' + (mine ? 'you' : 'this team') + '” is with the hometown discount' + U.htdIf(1) + '.</div>' +
      '<div class="aur-calls">' + L.map(function (r) {
        var p = r.p, ch = r.ch, gr = p.ct === 'MNR' ? E.graduation(p) : null, a = E.auctionPrice(p, 1), now = typeof r.cost[1] === 'number' ? r.cost[1] : 0;
        var cost = function (o) { return pathOf(p, ch.kind === 'elc' ? { elc: +o[0] } : { dec: { 1: +o[0] } }).cost[1] || 0; };
        // "3 yrs, $4.0M", short enough for a phone
        var say = function (o) { return o[0] === '0' ? 'Let go' : (ch.up === 'elcUp' && o[0] === '1' ? '1 more ELC year' : count(+o[0], 'yr')) + ', ' + U.m(cost(o)); }, hq = ch.opts.filter(function (o) { return o[0] === ch.model; })[0];
        return '<div class="aur-call' + (ch.made ? '' : ' todo') + '"><div><b>' + ui.plink(p) + '</b> <span class="faint small">' + [p.fd ? 'F/D' : p.pos, p.nt || p.t, p.age ? 'age ' + Math.floor(U.ageNow(p)) : ''].filter(Boolean).map(esc).join(' · ') + '</span><br><span class="small muted">' +
          (gr ? (gr.status === 'graduated' ? 'Graduated prospect' : 'Prospect due to graduate, ' + gr.cgp + ' of ' + gr.thr + ' games') : (UP[ch.up] || 'Deal up') + ', makes ' + U.sal(p.sal26)) + (a ? ' · auction ~' + U.m(a.mid) + (E.htdTeam(p) === t ? ', ' + U.m(E.htdPrice(a.mid)) + ' for ' + (mine ? 'you' : 'this team') + U.htdQ(p) : '') + (hq && hq[0] !== '0' && DP.cheaperBack(p, cost(hq), t) ? ', ' + DP.cheaperBack(p, cost(hq), t) : '') : '') + '</span></div>' +
          (r.pl && r.pl.r ? '<p class="small u-m0">Made in the auction room: <b>' + esc(ch.opts.filter(function (o) { return o[0] === ch.cur; }).map(say)[0] || 'done') + '</b></p>' :
            '<select class="plsel' + (ch.cur !== ch.model ? ' chg' : '') + '" data-plan="' + esc(p.id) + '" data-kind="' + ch.kind + '" data-y="1" data-model="' + esc(ch.model) + '" aria-label="Your call on ' + esc(p.n) + '"><option value=""' + (ch.made ? '' : ' selected') + '>' + (ch.made ? 'Not decided' : 'To decide') + (hq ? ' (★ ' + esc(say(hq)) + ')' : '') + '</option>' + ch.opts.map(function (o) { return '<option value="' + o[0] + '"' + (ch.made && o[0] === ch.cur ? ' selected' : '') + '>' + esc(say(o)) + ' · leaves ' + fm(M.space + cents(now) - cents(cost(o))) + (o[0] === ch.model ? ' ★' : '') + '</option>'; }).join('') + '</select>') + '</div>';
      }).join('') + '</div>';
    // (they sounded lost: what each would cost to win back, with the discount only this team has, stood a page further on)
    if (gone.length) {
      var htd = gone.some(function (r) { return E.htdTeam(r.p) === t; }), who = mine ? 'you' : 'this team';
      h += '<div class="u-mt pl-gone"><p class="small"><b>' + (L.length ? 'Also leaving' : 'Leaving') + ':</b> ' + U.m(E.sum(gone.map(function (r) { return r.cost[0] || 0; })), 1) + ' of salary in all. Their contracts and rights end, so there\'s no call to make now, but ' + who + ' can win them back in the auction like any other team' + (htd ? ', and ' + (mine ? 'pay ' : 'pays ') + U.rule('htd') + ' less than the winning bid with the hometown discount' + U.htdIf(1) : '') + '.</p><ul class="list-plain small">' + gone.map(function (r, i) {
        var a = E.auctionPrice(r.p, 1), own = E.htdTeam(r.p) === t;
        return '<li' + (i >= 5 ? ' class="xrow"' : '') + '>' + ui.plink(r.p) + ' <span class="faint">makes ' + U.sal(r.cost[0] || 0) + '</span><span class="pl-back">' + (a ? who + (mine ? ' pay' : ' pays') + ' about <b>' + U.m(own ? E.htdPrice(a.mid) : a.mid) + '</b>' + (own ? ' <span class="faint">with the discount</span>' + U.htdQ(r.p) : '') : '<span class="faint">no price estimate yet</span>') + '</span></li>';
      }).join('') + '</ul>' + ui.xmore2(gone.length, 5, 5, 'players') + '<p class="small u-mb0"><a href="' + here(t, 'auction') + '">Win someone back →</a></p></div>';
    }
    if (L.some(function (r) { return r.ch.made && !r.pl.r; })) h += '<p class="u-m0"><button type="button" class="btn sm ghost" id="pl-reset">Back to the site\'s picks</button></p>';
    return h + '</div>';
  }
  function planTab(box, t) {
    var E = DP.E, plan = DP.planOf(t), MP = DP.myPlan, T = MP ? MP.won(t) : [], B = DP.planFor(t, plan), P = T.length ? DP.planFor(t, plan, T) : B, Y = E.YEARS, n1 = B.yrs[1], M = DP.auctionMoney(t, plan), ROSTER = E.rosterLimit();
    var changed = P.rows.filter(function (r) { return r.ch && r.pl && r.ch.cur !== r.ch.model; }).length;
    var need = E.RULES.lineup || { F: 12, D: 6, G: 2 }, short = ['F', 'D', 'G'].filter(function (k) { return n1.pos[k] < need[k]; });
    var h = DP.auctionTiles(t, M);
    if (M.space < 0) h += '<div class="callout bad">These calls are ' + fm(-M.space) + ' over the ' + Y[1] + ' cap. Let someone go, pick a cheaper length, or plan a trade.</div>';
    else if (n1.open < 0) h += '<div class="callout warn">That\'s ' + n1.n + ' players for ' + ROSTER + ' Active and Bench spots in ' + Y[1] + '. Prospects still in the minors don\'t need one; everyone else does.</div>';
    else if (short.length) h += '<p class="small muted pl-short">Starters still to find for ' + Y[1] + ': ' + short.map(function (k) { return '<b>' + (need[k] - n1.pos[k]) + ' ' + k + '</b>'; }).join(', ') + ' (a lineup is ' + need.F + ' F, ' + need.D + ' D, ' + need.G + ' G).</p>';
    h += callsCard(t, B, M);
    h += '<div class="u-mt card flush" data-fold="What every player costs each season, later decisions, cap space by season"><h2>Roster by season' + (changed ? ' <span class="badge warn">' + changed + ' change' + (changed > 1 ? 's' : '') + ' from the site\'s picks</span>' : '') + '</h2>' +
      '<div class="hint">Every player and what he costs each season, with the calls above' + (MP ? ' and the players on your auction plan at their target prices' : '') + '. Decisions of later summers can be tried in the table; ★ marks the site\'s pick. ' +
      '<span class="pk c-con">signed</span> <span class="pk c-elc">new ELC</span> <span class="pk c-re">re-sign (planned)</span> <span class="pk c-auc">auction (planned)</span> <span class="pk c-mnr">MNR, $0</span> <span class="pk c-ufa">rights end</span></div>';
    var main = P.rows.filter(function (r) { return r.tg || r.p.ct !== 'MNR' || (known(r.p.grad) && r.p.grad <= 1); });
    var far = P.rows.filter(function (r) { return main.indexOf(r) < 0; });
    // phones: the season columns sit off-screen, so the footer's deciding rows first (seventh HQ usability test)
    h += '<p class="u-pad ph-only small">Cap space by season' + (T.length ? ' with your ' + count(T.length, 'target') : '') + ': ' + P.yrs.map(function (o) { return esc(Y[o.y].slice(2)) + ' <b class="' + (o.space < 0 ? 'bad' : '') + '">' + U.m(o.space) + '</b>' + (o.y > 0 ? ' (' + (o.open < 0 ? -o.open + ' over' : o.open + ' open') + ')' : ''); }).join(' · ') + '. Swipe the table for each player\'s cost by season.</p>';
    h += '<div class="u-pad tbl-wrap"><table class="t plan"><thead><tr><th>Player</th><th>Now</th><th>Next decision</th>' + Y.map(function (y) { return '<th class="num">' + y.slice(2) + '</th>'; }).join('') + '</tr></thead><tbody>';
    // the next decision: next summer's is made in the box above, later ones here, and a player whose rights end can go on the plan
    var few = function (s) { return String(s).replace('Sign ELC: ', 'ELC ').replace(' @ ', ', '); };   // (short words: seven seasons stand next to it)
    var next = function (r) {
      var p = r.p, ch = r.ch, on = MP && r.cost[1] !== null && r.status[1] === 'Auction', at = '<span class="faint small">' + (ch ? yr(ch.y) : yr(1)) + '</span> '; if (!ch && !r.tg) return '';
      if (r.tg || (MP && ch.kind === 'rebuy') || on) return at + '<span class="small">' + (r.tg || on ? 'to win' + (r.tg ? '' : ' back') : 'leaves' + (E.auction.none ? '' : ', ~' + U.m(E.auctionPrice(p, 1).mid))) + '</span> ' + MP.btn(p.id, t);
      if (ch.y === 1 && ch.kind !== 'rebuy') return at + '<button type="button" class="linkbtn small" data-tocall="' + esc(p.id) + '" title="Change it under the calls above">' + esc(few(ch.opts.filter(function (o) { return o[0] === ch.cur; }).map(function (o) { return o[1]; })[0] || '')) + (ch.made ? '' : ' ★') + '</button>';
      return at + '<select class="plsel' + (ch.cur !== ch.model ? ' chg' : '') + '" data-plan="' + esc(p.id) + '" data-kind="' + ch.kind + '" data-y="' + ch.y + '" data-model="' + esc(ch.model) + '" aria-label="Decision for ' + esc(p.n) + '">' + ch.opts.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === ch.cur ? ' selected' : '') + '>' + esc(few(o[1])) + (o[0] === ch.model && ch.kind !== 'rebuy' ? ' ★' : '') + '</option>'; }).join('') + '</select>';
    };
    [['F', 'Forwards'], ['D', 'Defense'], ['G', 'Goalies']].forEach(function (g) {
      var rs = main.filter(function (r) { return r.p.slot === g[0]; }).sort(function (a, b) { return (a.tg ? 1 : 0) - (b.tg ? 1 : 0) || (b.p.ct === 'MNR' ? -1 : b.cost[0] || 0) - (a.p.ct === 'MNR' ? -1 : a.cost[0] || 0) || b.p.WAR - a.p.WAR; });
      h += '<tr class="grp"><td colspan="' + (3 + Y.length) + '">' + g[1] + ' <span class="faint small">' + P.yrs.slice(0, 4).map(function (o) { return Y[o.y].slice(2) + ': ' + (o.pos[g[0]] || 0); }).join(' · ') + ' (lineup needs ' + need[g[0]] + ')</span></td></tr>';
      rs.forEach(function (r) {
        var p = r.p; if (r.tg) { h += '<tr><td>' + ui.pcell(p, { pos: 1, av: false }) + '</td><td class="nw small muted">auction target</td><td class="nw">' + next(r) + '</td>' + Y.map(function (_, y) { return cell(r, y); }).join('') + '</tr>'; return; }
        var gr = p.ct === 'MNR' ? E.graduation(p) : null, deal = DP.dealText(p);
        h += '<tr><td>' + ui.pcell(p, { pos: 1, av: false }) + '</td>' +
          '<td class="nw">' + ui.pill(p.ct) + ' ' + (p.ct === 'MNR' ? '<span class="small muted">' + gr.cgp + '/' + gr.thr + ' GP</span>' : '<span class="pl-now">' + U.sal(p.sal26) + '</span>') + (deal ? (function () { var left = p.cy.map(function (x) { return typeof x === 'number'; }).lastIndexOf(true) + 1; return left > 0 ? ' <span class="faint small nw" title="' + esc(deal + '; ' + left + ' season' + (left > 1 ? 's' : '') + ' left, this one included') + '">' + left + ' yr' + (left > 1 ? 's' : '') + ' left</span>' : ''; })() : '') + (DP.fsTag ? DP.fsTag(p) : '') + '</td>' +
          '<td class="nw">' +
          next(r) + '</td>' +
          Y.map(function (_, y) { return cell(r, y); }).join('') + '</tr>';
      });
    });
    var foot = function (label, f, cls) { return '<tr class="' + (cls || '') + '"><td colspan="3"><b>' + label + '</b></td>' + P.yrs.map(function (o) { return '<td class="num">' + f(o) + '</td>'; }).join('') + '</tr>'; };
    h += '</tbody><tfoot>' +
      foot('Committed <span class="faint small">contracts, planned deals and dead cap</span>', function (o) { return U.m(o.total, 1); }, 'sum') +
      foot('Cap', function (o) { return '$' + o.cap + 'M'; }) +
      foot('Cap space' + (T.length ? ' <span class="faint small">with your ' + count(T.length, 'target') + ' won</span>' : ''), function (o) { return '<b class="' + (o.space < 0 ? 'bad' : 'good') + '">' + U.m(o.space) + '</b>'; }) +
      foot('Players on the roster <span class="faint small">of ' + ROSTER + ' Active + Bench</span>', function (o) { return '<span class="' + (o.n > ROSTER ? 'bad' : '') + '">' + o.n + '</span>'; }) +
      foot('Open spots', function (o) { return o.open < 0 ? '<span class="bad" title="More players than Active + Bench spots: some go to the minors (MNR) or are let go">' + (-o.open) + ' over</span>' : o.open; }) +
      foot('Forwards / defense / goalies', function (o) { return ['F', 'D', 'G'].map(function (k) { return '<span class="' + (o.y > 0 && o.pos[k] < need[k] ? 'warn' : '') + '">' + (o.pos[k] || 0) + '</span>'; }).join('<span class="faint">/</span>'); }) +
      foot('MNR prospects <span class="faint small">$0</span>', function (o) { return o.mnr; }) + '</tfoot></table></div>' +
      '<p class="u-pad small muted">' + DP.sy(0) + ' is the roster as it stands in Fantrax (Active and Bench slots count against the cap; IR and Minors slots don\'t). Later seasons count every contract, because nobody knows yet who will be on IR or in the minors. A graduated MNR signs his ELC the summer after he graduates: $' + E.RULES.elcSalary + 'M for 1 or 2 years, your choice. Re-sign prices follow the league rules; decisions after the first one on each player follow the site\'s pick. Auction prices are projections, or your own target prices.</p></div>';
    if (far.length) h += '<details class="u-mt card"><summary><b>' + far.length + ' prospects further out</b> <span class="small muted">MNR players not projected to need an ELC before ' + Y[3] + '</span></summary><ul class="small" style="columns:2;margin:8px 0 0;padding-left:18px">' +
      far.sort(function (a, b) { return (known(a.p.grad) ? a.p.grad : 9) - (known(b.p.grad) ? b.p.grad : 9) || b.p.DV - a.p.DV; }).map(function (r) { return '<li>' + ui.plink(r.p) + ' <span class="faint">' + esc(r.p.slot) + ' · ' + Math.floor(U.ageNow(r.p) || 0) + 'y · ' + (known(r.p.grad) && r.p.grad + 1 <= 6 ? 'ELC from ' + Y[r.p.grad + 1] + ' (projected)' : 'not projected to graduate by ' + Y[6]) + '</span></li>'; }).join('') + '</ul></details>';
    h += '<div class="u-mt card" data-fold="Signed deals, new ELCs, re-signs and dead cap against the cap"><h2>Committed money by season</h2><div class="hint">Dashed line = ' + esc(U.poss(U.teamName(t))) + ' cap each season.</div><div id="pl-chart"></div></div>';
    box.innerHTML = h;
    var series = [['Signed deals', 'signed'], ['New ELCs', 'elc'], ['Re-signs (planned)', 're'], ['Auction (planned)', 'auc'], ['Dead cap', 'dead']].map(function (s) {
      return { name: s[0], values: P.yrs.map(function (o) { return +o[s[1]].toFixed(2); }), color: C.CT[s[1]] };
    }).filter(function (s) { return s.values.some(function (v) { return v > 0; }); });
    U.qs('#pl-chart', box).innerHTML = C.stacked(Y.map(function (y) { return y.slice(2); }), series, { refLine: P.yrs.map(function (o) { return o.cap; }), refLabel: 'cap', fmt: function (v) { return U.m(v); }, tickFmt: function (v) { return '$' + v + 'M'; }, title: 'Committed money by season', width: C.full(), height: 260 });
    U.qsa('select[data-plan]', box).forEach(function (s) {
      s.addEventListener('change', function () {
        var id = s.dataset.plan, v = s.value;
        keep(t, function (pl) {
          if (v === '' || (v === s.dataset.model && s.dataset.y !== '1')) delete pl[id];
          else if (s.dataset.kind === 'elc') pl[id] = { elc: +v };
          else if (s.dataset.kind === 'rebuy') pl[id] = { rebuy: 1 };
          else { var d = {}; d[s.dataset.y] = +v; pl[id] = { dec: d }; }
        });
        DP.render();
      });
    });
    var toCall = function (id) { var c = U.qsa('#pl-calls select', box).filter(function (x) { return id ? x.dataset.plan === id : x.value === ''; })[0], b = (c && c.closest('.aur-call')) || U.qs('#pl-calls', box); 
      // the whole box of that player between the header and a phone's bottom bar: near the top unless it is all in view ("Start" only
      // put a ring around a select under the bar, and looked dead)
      // (the first one with the card's heading above it)
      var r = (c && c === U.qs('#pl-calls select', box) && !id ? U.qs('#pl-calls', box) : b).getBoundingClientRect(), end = b.getBoundingClientRect().bottom, up = ui.headH(b) + 10, bar = U.qs('#tabbar'), low = window.innerHeight - (bar && bar.offsetHeight ? bar.offsetHeight : 0) - 10;
      if (r.top < up || end > low) window.scrollTo({ top: window.scrollY + r.top - up - (id ? 40 : 0), behavior: U.glide() });
      if (c) c.focus({ preventScroll: true });
      b.classList.remove('pl-here'); void b.offsetWidth; b.classList.add('pl-here');
    };
    U.qsa('[data-tocall]', box).forEach(function (b) { b.addEventListener('click', function () { toCall(b.dataset.tocall); }); });
    U.qs('#os-step', box.parentNode).onclick = function (e) { if (e.target.closest('[data-step]')) toCall(''); };
    if (MP) MP.watch(function () { if (!document.body.contains(box)) return false; DP.render(); });
    var rs = U.qs('#pl-reset', box); if (rs) rs.addEventListener('click', function () {
      var was = U.store.get('plan_' + t, null); keep(t, function (pl) { Object.keys(pl).forEach(function (id) { delete pl[id]; }); }); DP.render();
      U.undo('Back to the site\'s picks', function () { if (was) U.store.set('plan_' + t, was); DP.render(); });
    });
  }

  // ---------------------------------------------------------------- League outlook tab
  function leagueTab(box, q, go) {
    var E = DP.E, me = DP.state.team, Y = E.YEARS, NY = 5, mode = q.mode === 'signed' ? 'signed' : 'model', s = Math.min(4, Math.max(1, +q.s || 1));
    var teams = E.teams.map(function (t) { return { t: t, y: DP.planFor(t, {}).yrs }; });
    var tot = function (o) { return mode === 'signed' ? o.signed + o.dead : o.total; }, cnt = function (o) { return o.y === 0 ? o.n : mode === 'signed' ? o.nSigned : o.n; };
    var ev = E.P.filter(function (p) { return p.gm; }).map(function (p) { var e = DP.contractEvent(p); return e ? { p: p, e: e } : null; }).filter(Boolean);
    var h = '<div class="card flush"><h2>Cap space by team and season</h2><div class="hint">Each team\'s cap space, with what it has committed and how many players that covers. ' +
      '<b>With the site\'s picks</b> adds the ELCs for MNR players projected to graduate and the re-signs the site would make; <b>signed deals only</b> counts contracts that exist today (plus dead cap). ' + DP.sy(0) + ' is each team\'s own cap after traded cap space.</div>' +
      '<div class="u-pad controls"><div class="seg"><button data-mode="model" class="' + (mode === 'model' ? 'on' : '') + '">With the site\'s picks</button><button data-mode="signed" class="' + (mode === 'signed' ? 'on' : '') + '">Signed deals only</button></div></div><div id="lg-cap" class="u-pad u-padb"></div></div>';
    h += '<div class="u-mt card flush" data-fold="Contracts ending and decisions due, by team"><h2>What comes off the books each summer</h2><div class="hint">Contracts ending and decisions due, by team. <span class="pk c-ufa">UFA</span> rights end, back to the auction (contract up, or ' + U.rule('age') + ' and older) · <span class="pk c-re">RFA</span> re-sign decision · <span class="pk c-elc">ELC up</span> entry-level deal ends · <span class="pk c-mnr">sign</span> a graduated MNR needs his ELC. The $ figure is the salary those contracts carry in their last season.</div><div id="lg-exp" class="u-pad u-padb"></div></div>';
    h += '<div class="u-mt card flush" data-fold="Every player whose deal ends or needs a decision"><h2>Every contract event, summer by summer</h2><div class="u-pad controls"><div class="seg">' + [1, 2, 3, 4].map(function (k) { return '<button data-s="' + k + '" class="' + (k === s ? 'on' : '') + '">Summer ' + yr(k) + '</button>'; }).join('') + '</div></div><div id="lg-ev" class="u-pad u-padb"></div></div>';
    box.innerHTML = h;
    U.qsa('[data-mode]', box).forEach(function (b) { b.addEventListener('click', function () { go({ mode: b.dataset.mode === 'model' ? '' : 'signed' }); }); });
    U.qsa('[data-s]', box).forEach(function (b) { b.addEventListener('click', function () { go({ s: b.dataset.s === '1' ? '' : b.dataset.s }); }); });
    ui.table(U.qs('#lg-cap', box), {
      rows: teams, sort: 'y1', csv: 'league-cap-outlook.csv', rowCls: function (r) { return r.t === me ? 'mine' : ''; },
      cols: [{ k: 't', l: 'Team', v: function (r) { return U.teamName(r.t); }, f: function (r) { return '<a href="' + U.hash('offseason', null, { team: r.t }) + '">' + U.teamChip(r.t, { b: 1 }) + '</a>'; } }]
        .concat(Y.slice(0, NY).map(function (y, i) {
          return { k: 'y' + i, l: y, cls: 'num', v: function (r) { return r.y[i].cap - tot(r.y[i]); }, csv: function (r) { return (r.y[i].cap - tot(r.y[i])).toFixed(2); },
            f: function (r) { var o = r.y[i], sp = o.cap - tot(o); return '<b class="' + (sp < 0 ? 'bad' : sp > 0.25 * o.cap ? 'good' : '') + '">' + U.m(sp) + '</b><br><span class="small faint">' + U.m(tot(o), 1) + ' · ' + cnt(o) + ' player' + (cnt(o) === 1 ? '' : 's') + '</span>'; } };
        }))
    });
    var chip = function (cls, n, lab) { return n ? '<span class="pk ' + cls + '">' + n + ' ' + lab + '</span> ' : ''; };
    ui.table(U.qs('#lg-exp', box), {
      rows: E.teams.map(function (t) {
        var mine = ev.filter(function (x) { return x.p.gm === t; });
        return { t: t, s: [1, 2, 3, 4].map(function (k) { var l = mine.filter(function (x) { return x.e.y === k; }), c = function (ty) { return l.filter(function (x) { return x.e.type === ty; }).length; }; return { ufa: c('ufa'), rfa: c('rfa'), elcup: c('elcup'), sign: c('sign'), sal: E.sum(l.map(function (x) { return x.e.sal || 0; })) }; }) };
      }), sort: 's0', rowCls: function (r) { return r.t === me ? 'mine' : ''; },
      cols: [{ k: 't', l: 'Team', v: function (r) { return U.teamName(r.t); }, f: function (r) { return '<a href="' + U.hash('offseason', null, { team: r.t }) + '">' + U.teamChip(r.t, { b: 1 }) + '</a>'; } }]
        .concat([1, 2, 3, 4].map(function (k, i) {
          return { k: 's' + i, l: 'Summer ' + yr(k), cls: 'cw-m', v: function (r) { return r.s[i].sal; },
            f: function (r) { var x = r.s[i]; return (chip('c-ufa', x.ufa, 'UFA') + chip('c-re', x.rfa, 'RFA') + chip('c-elc', x.elcup, 'ELC up') + chip('c-mnr', x.sign, 'sign') || '<span class="faint">–</span>') + (x.sal ? '<br><span class="small faint">' + U.m(x.sal, 1) + ' ending</span>' : ''); } };
        }))
    });
    var call = function (x) {
      var e = x.e, p = x.p;
      if (e.type === 'sign') return 'ELC ' + U.m(E.RULES.elcSalary) + ' (1 or 2 yrs)';
      if (e.type === 'ufa') { if (e.y !== 1) return '–'; var a = E.auctionPrice(p, 1); return !a ? 'auction, no price yet' : 'auction ~' + U.m(a.mid) + ' · ' + a.term + ' yr' + (a.term > 1 ? 's' : ''); }
      var pk = e.d && e.d.pick; return pk ? (e.d.kind === 'elcUp' && pk.L === 1 ? '1-yr ELC ext' : 'Re-sign ' + pk.L + ' yr' + (pk.L > 1 ? 's' : '')) + ' @ ' + U.m(pk.price) : 'Let go';
    };
    ui.table(U.qs('#lg-ev', box), {
      rows: ev.filter(function (x) { return x.e.y === s; }), sort: 'war', csv: 'contract-events-' + yr(s) + '.csv', search: function (x) { return x.p.n + ' ' + x.p.gm; }, page: 40,
      empty: 'Nothing due that summer.',
      filters: [{ l: 'Team', opts: [['', 'All']].concat(DP.meta.gms.map(function (g) { return [g.code, g.name]; })), fn: function (x, v) { return x.p.gm === v; } },
        { l: 'Event', opts: [['', 'All']].concat(Object.keys(EVENT).map(function (k) { return [k, EVENT[k]]; })), fn: function (x, v) { return x.e.type === v; } }],
      rowCls: function (x) { return x.p.gm === me ? 'mine' : ''; },
      cols: [{ k: 'n', l: 'Player', v: function (x) { return x.p.n; }, f: function (x) { return ui.pcell(x.p); } },
        { k: 'gm', l: 'GM', v: function (x) { return x.p.gm; }, f: function (x) { return U.teamLabel(x.p.gm); } },
        { k: 'now', l: 'Now', cls: 'cw-m', v: function (x) { return x.p.sal26; }, f: function (x) { var d = DP.dealText(x.p); return ui.pill(x.p.ct) + ' ' + (x.p.ct === 'MNR' ? '' : U.sal(x.p.sal26)) + (d ? '<br><span class="faint small">' + esc(d) + '</span>' : ''); }, csv: function (x) { return x.p.ct + ' ' + x.p.sal26; } },
        { k: 'ev', l: 'Event', cls: 'cw-m', v: function (x) { return EVENT[x.e.type]; }, f: function (x) { return '<span class="pk ' + ({ ufa: 'c-ufa', rfa: 'c-re', elcup: 'c-elc', sign: 'c-mnr' })[x.e.type] + '">' + esc(EVENT[x.e.type]) + '</span>' + (x.e.d && x.e.d.why === 'age' ? ' <span class="faint small">' + U.rule('age') + '+</span>' : ''); } },
        { k: 'age', l: 'Age that June 30', cls: 'num', v: function (x) { return E.ageJune30(x.p, s); }, f: function (x) { return U.fmt(E.ageJune30(x.p, s), 1); } },
        { k: 'war', l: 'WAR ' + Y[s].slice(2), cls: 'num', v: function (x) { return x.p.yWar ? x.p.yWar[s] : null; }, f: function (x) { return x.p.yWar ? U.fmt(x.p.yWar[s], 1) : '–'; } },
        { k: 'call', l: 'Model call / projection', cls: 'cw-m', v: function (x) { return call(x); }, f: function (x) { return '<span class="small">' + esc(call(x)) + '</span>'; } }]
    });
  }
})();
